package com.divoox.rastreo

import android.annotation.SuppressLint
import android.app.Activity
import android.app.ActivityOptions
import android.app.Application
import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Outline
import android.content.res.Configuration
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.ViewOutlineProvider
import android.view.WindowManager
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import java.util.Locale
import kotlin.math.abs

/**
 * C-BURBUJA-DRIVER: la burbuja que se ve. Aquí solo se pinta, se arrastra y se toca: cuándo sale lo decide
 * `ModoBurbuja`. Es del servicio de rastreo (no hay otro servicio) y todo corre en el hilo principal.
 * No recibe el teclado ni tapa los toques de fuera del círculo.
 */
internal class BurbujaVentana(private val ctx: Context) : Application.ActivityLifecycleCallbacks {
  private val hilo = Handler(Looper.getMainLooper())
  private val ventanas = ctx.getSystemService(Context.WINDOW_SERVICE) as WindowManager
  private val densidad = ctx.resources.displayMetrics.density
  private val lado = px(56)
  private var burbuja: View? = null
  private var letrero: TextView? = null
  private var puesta: WindowManager.LayoutParams? = null
  private var zona: View? = null
  private var derecha = true
  private var y = -1
  /** Las pantallas de Driver que están a la vista, por identidad: nunca se guarda la pantalla. */
  private val aLaVista = HashSet<Int>()
  private var modo: ModoBurbuja? = null

  fun crearModo(puede: () -> Boolean): ModoBurbuja {
    val nuevo = ModoBurbuja(
      puede = puede,
      permiso = { conPermiso(ctx) },
      // Un cuadro del sistema encima de Driver lo pausa sin sacarlo de la vista: ahí tampoco sale.
      alFrente = { aLaVista.isNotEmpty() || Telefono.appAlFrente() },
      poner = ::poner,
      quitar = ::quitar,
      hayOferta = { avisoDeOferta() != null },
      pintarOferta = ::pintarOferta,
      enUnRato = { tarea -> hilo.postDelayed({ tarea() }, 1_000) },
      escondida = Sesion.burbujaEscondida(ctx),
      alEsconder = { Sesion.esconderBurbuja(ctx) },
      enPantalla = { tarea -> if (Looper.myLooper() == Looper.getMainLooper()) tarea() else hilo.post { tarea() } },
      anotar = { que -> Bitacora.anotar(Bitacora.BURBUJA, que) },
      alFallar = { detalle -> Bitacora.anotar(Bitacora.BURBUJA_FALLO, detalle) },
    )
    modo = nuevo
    (ctx.applicationContext as Application).registerActivityLifecycleCallbacks(this)
    return nuevo
  }

  /** El servicio se para: se deja de mirar la app y se quita lo que haya. Nunca lanza. */
  fun parar() {
    modo?.parar()
    try {
      (ctx.applicationContext as Application).unregisterActivityLifecycleCallbacks(this)
    } catch (e: RuntimeException) {
      Bitacora.anotar(Bitacora.BURBUJA_FALLO, "parar · ${e.javaClass.simpleName}")
    }
  }

  private fun px(dp: Int) = (dp * densidad).toInt()

  private fun espanol() = Locale.getDefault().language == "es"

  private fun medidas(tamano: Int, banderas: Int) = WindowManager.LayoutParams(
    tamano,
    tamano,
    @Suppress("DEPRECATION")
    if (Build.VERSION.SDK_INT >= 26) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY else WindowManager.LayoutParams.TYPE_PHONE,
    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or banderas,
    PixelFormat.TRANSLUCENT,
  )

  private fun anchoPantalla() = ctx.resources.displayMetrics.widthPixels

  private fun altoPantalla() = ctx.resources.displayMetrics.heightPixels

  private fun fondo(color: Int) = GradientDrawable().apply {
    cornerRadius = lado / 2f
    setColor(color)
  }

  private fun circulo(color: Int) = GradientDrawable().apply {
    shape = GradientDrawable.OVAL
    setColor(color)
  }

  private fun poner() {
    if (burbuja != null) return
    // El ícono oficial de Driver (isotipo sobre azul), que ya sale de los vectores de la marca.
    val icono = ImageView(ctx).apply {
      setImageDrawable(ctx.packageManager.getApplicationIcon(ctx.packageName))
      clipToOutline = true
      outlineProvider = object : ViewOutlineProvider() {
        override fun getOutline(v: View, o: Outline) = o.setOval(0, 0, v.width, v.height)
      }
    }
    val texto = TextView(ctx).apply {
      text = if (espanol()) "Oferta nueva" else "New offer"
      textSize = 16f
      setTypeface(typeface, Typeface.BOLD)
      setTextColor(Color.WHITE)
      setSingleLine()
      setPadding(px(8), 0, px(16), 0)
      visibility = View.GONE
    }
    val vista = object : LinearLayout(ctx) {
      /** Al girar la pantalla cambian el ancho y el alto: vuelve a su borde. */
      override fun onConfigurationChanged(nueva: Configuration?) {
        super.onConfigurationChanged(nueva)
        hilo.post { sinCaerse("girar") { pegarAlBorde() } }
      }
    }.apply {
      gravity = Gravity.CENTER_VERTICAL
      background = fondo(Color.WHITE)
      setPadding(px(2), px(2), px(2), px(2))
      addView(icono, LinearLayout.LayoutParams(lado - px(4), lado - px(4)))
      addView(texto, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
      contentDescription = if (espanol()) "Abrir Divoox Driver" else "Open Divoox Driver"
      setOnClickListener { sinCaerse("abrir") { abrir() } }
    }
    val p = medidas(lado, 0).apply { gravity = Gravity.TOP or Gravity.LEFT }
    p.width = WRAP_CONTENT
    if (y < 0) y = altoPantalla() / 3
    p.x = ModoBurbuja.alBorde(derecha, lado, anchoPantalla())
    p.y = ModoBurbuja.dentro(y, lado, altoPantalla())
    escuchar(vista, p)
    ventanas.addView(vista, p)
    burbuja = vista
    letrero = texto
    puesta = p
    Bitacora.medir(Bitacora.BURBUJA, "visible")
  }

  private fun quitar() {
    quitarZona()
    val vista = burbuja ?: return
    burbuja = null
    letrero = null
    puesta = null
    ventanas.removeViewImmediate(vista)
    Bitacora.medir(Bitacora.BURBUJA, "quitada")
  }

  /** Con una oferta: rojo de la marca y su texto. Se queda pegada al mismo borde y a la misma altura. */
  private fun pintarOferta(si: Boolean) {
    val vista = burbuja ?: return
    letrero?.visibility = if (si) View.VISIBLE else View.GONE
    vista.background = fondo(if (si) Color.parseColor("#F20D20") else Color.WHITE)
    vista.contentDescription = when {
      si && espanol() -> "Oferta nueva. Abrir Divoox Driver"
      si -> "New offer. Open Divoox Driver"
      espanol() -> "Abrir Divoox Driver"
      else -> "Open Divoox Driver"
    }
    pegarAlBorde()
    Bitacora.medir(Bitacora.BURBUJA, if (si) "oferta" else "oferta_fin")
  }

  private fun pegarAlBorde() {
    val vista = burbuja ?: return
    val p = puesta ?: return
    vista.measure(View.MeasureSpec.UNSPECIFIED, View.MeasureSpec.UNSPECIFIED)
    p.x = ModoBurbuja.alBorde(derecha, vista.measuredWidth, anchoPantalla())
    p.y = ModoBurbuja.dentro(y, vista.measuredHeight, altoPantalla())
    ventanas.updateViewLayout(vista, p)
  }

  /**
   * El aviso que pone `packages/oferta-bloqueo` (C-OFERTA-SOBRE-BLOQUEO). Aquí SOLO se lee: ni se pone, ni
   * se quita, ni se cambia su sonido.
   */
  private fun avisoDeOferta(): Notification? =
    (ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager)
      .activeNotifications.firstOrNull { it.tag == AVISO_OFERTA }?.notification

  /** Con una oferta puesta, lo mismo que tocar su aviso; si no, abre Driver. */
  private fun abrir() {
    val oferta = try {
      avisoDeOferta()?.contentIntent
    } catch (e: RuntimeException) {
      null
    }
    try {
      if (oferta != null) {
        val opciones = if (Build.VERSION.SDK_INT >= 34) {
          ActivityOptions.makeBasic()
            .setPendingIntentBackgroundActivityStartMode(ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED)
            .toBundle()
        } else {
          null
        }
        oferta.send(ctx, 0, null, null, null, null, opciones)
        Bitacora.medir(Bitacora.BURBUJA, "tocada_oferta")
        return
      }
    } catch (e: Exception) {
      Bitacora.anotar(Bitacora.BURBUJA_FALLO, "abrir_oferta · ${e.javaClass.simpleName}")
    }
    abrirDriver()
  }

  private fun abrirDriver() {
    val abrir = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName) ?: return
    ctx.startActivity(abrir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP))
    Bitacora.medir(Bitacora.BURBUJA, "tocada")
  }

  @SuppressLint("ClickableViewAccessibility") // el toque sin arrastre llama a performClick
  private fun escuchar(vista: View, p: WindowManager.LayoutParams) {
    val margen = ViewConfiguration.get(ctx).scaledTouchSlop
    var dedoX = 0f
    var dedoY = 0f
    var desdeX = 0
    var desdeY = 0
    var arrastra = false
    vista.setOnTouchListener { v, e ->
      sinCaerse("mover") {
        when (e.actionMasked) {
          MotionEvent.ACTION_DOWN -> {
            desdeX = p.x
            desdeY = p.y
            dedoX = e.rawX
            dedoY = e.rawY
            arrastra = false
          }
          MotionEvent.ACTION_MOVE -> {
            val dx = (e.rawX - dedoX).toInt()
            val dy = (e.rawY - dedoY).toInt()
            if (!arrastra && (abs(dx) > margen || abs(dy) > margen)) {
              arrastra = true
              ponerZona()
            }
            if (arrastra) {
              p.x = desdeX + dx
              p.y = desdeY + dy
              ventanas.updateViewLayout(v, p)
              zona?.alpha = if (sobreLaZona(e)) 1f else 0.75f
            }
          }
          MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
            val suelta = e.actionMasked == MotionEvent.ACTION_UP
            val fuera = suelta && arrastra && sobreLaZona(e)
            quitarZona()
            when {
              fuera -> modo?.esconder()
              arrastra -> {
                derecha = ModoBurbuja.masCercaDeLaDerecha(p.x, v.width, anchoPantalla())
                y = maxOf(0, p.y)
                p.x = ModoBurbuja.alBorde(derecha, v.width, anchoPantalla())
                p.y = y
                ventanas.updateViewLayout(v, p)
              }
              suelta -> v.performClick()
            }
          }
        }
      }
      true
    }
  }

  private fun sobreLaZona(e: MotionEvent): Boolean {
    val z = zona ?: return false
    val esquina = IntArray(2).also { z.getLocationOnScreen(it) }
    return ModoBurbuja.sobreLaZona(e.rawX, e.rawY, esquina[0] + z.width / 2f, esquina[1] + z.height / 2f, px(72).toFloat())
  }

  /** Abajo, solo mientras se arrastra: soltarla ahí la quita. */
  private fun ponerZona() {
    if (zona != null) return
    val vista = TextView(ctx).apply {
      text = "\u2715"
      textSize = 24f
      gravity = Gravity.CENTER
      setTextColor(Color.WHITE)
      background = circulo(Color.parseColor("#101010"))
      alpha = 0.75f
      contentDescription = if (espanol()) "Quitar" else "Remove"
    }
    val p = medidas(px(64), WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE)
    p.gravity = Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
    p.y = px(48)
    ventanas.addView(vista, p)
    zona = vista
  }

  private fun quitarZona() {
    val vista = zona ?: return
    zona = null
    ventanas.removeViewImmediate(vista)
  }

  private fun sinCaerse(donde: String, hacer: () -> Unit) {
    try {
      hacer()
    } catch (e: Exception) {
      Bitacora.anotar(Bitacora.BURBUJA_FALLO, "$donde · ${e.javaClass.simpleName}")
    }
  }

  // ¿Driver está a la vista? Al abrirse la burbuja se va enseguida; al salir se espera un segundo, porque
  // Android tarda en decir que ya no está al frente. El reloj de envío lo repasa cada treinta segundos.
  private fun seVe(a: Activity) {
    aLaVista.add(System.identityHashCode(a))
    modo?.mirar()
  }

  private fun noSeVe(a: Activity) {
    aLaVista.remove(System.identityHashCode(a))
    hilo.postDelayed({ modo?.mirar() }, 1_000)
  }

  override fun onActivityStarted(a: Activity) = seVe(a)
  override fun onActivityResumed(a: Activity) = seVe(a)
  override fun onActivityPaused(a: Activity) = seVe(a)
  override fun onActivityStopped(a: Activity) = noSeVe(a)
  override fun onActivityDestroyed(a: Activity) = noSeVe(a)
  override fun onActivityCreated(a: Activity, b: Bundle?) = Unit
  override fun onActivitySaveInstanceState(a: Activity, b: Bundle) = Unit

  companion object {
    /** La etiqueta de `EstadoBloqueo.TAG`: una prueba comprueba que sea la misma. */
    private const val AVISO_OFERTA = "divoox-oferta"

    fun conPermiso(ctx: Context): Boolean = Settings.canDrawOverlays(ctx.applicationContext)

    /** La pantalla de Android donde se da el permiso. Desde Android 11 abre la lista de apps. */
    fun pedirPermiso(ctx: Context): Boolean = try {
      ctx.applicationContext.startActivity(
        Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${ctx.packageName}"))
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      )
      true
    } catch (e: RuntimeException) {
      Bitacora.anotar(Bitacora.BURBUJA_FALLO, "permiso · ${e.javaClass.simpleName}")
      false
    }
  }
}
