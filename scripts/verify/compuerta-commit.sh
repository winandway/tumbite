#!/bin/sh
# C-COMPUERTA-EN-FILA (2 dic 2026): la compuerta del commit, completa (lint-staged, secretos y las pruebas
# de lo que cambió). La corre .husky/pre-commit dentro de la fila única de la máquina (en-fila.mjs).
set -e
npx lint-staged
gitleaks git --pre-commit --staged --no-banner --redact
npx vitest run --changed --passWithNoTests
