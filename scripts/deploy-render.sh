#!/bin/bash
# ============================================================
# GUIA DEPLOY POLYEXCEL - RENDER.COM
# ============================================================
echo ""
echo "=== POLYEXCEL - GUIA DE DEPLOY ==="
echo ""
echo "1. Crie conta em https://render.com"
echo "2. Crie um repositório Git com o projeto"
echo "3. No Render: New > Blueprint > conecte o repo"
echo "   (o render.yaml configura tudo automaticamente)"
echo "4. Após deploy, popule o banco:"
echo "   curl -X POST https://SEU-APP.onrender.com/api/setup \\\necho "     -H 'Content-Type: application/json' \\\n"     -d '{"setupKey":"polyexcel-2026-setup"}'"
echo "5. Acesse https://SEU-APP.onrender.com"
echo "   Login: admin / Admin@123"
echo ""
