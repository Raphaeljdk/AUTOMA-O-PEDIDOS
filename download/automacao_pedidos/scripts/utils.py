# scripts/utils.py
import os
import json
import logging
from datetime import datetime, timedelta

logger = logging.getLogger(__name__)


def load_config():
    """Carrega configurações do config.json."""
    config_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'config.json')
    try:
        with open(config_path, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception as e:
        logger.error(f"Erro ao carregar config.json: {e}")
        raise


def get_semana_seguinte():
    """Retorna data de início e fim da próxima segunda-feira a sexta-feira."""
    hoje = datetime.now()
    # Próxima segunda-feira
    dias_ate_seg = (7 - hoje.weekday()) % 7
    if dias_ate_seg == 0:
        dias_ate_seg = 7
    seg_prox = hoje + timedelta(days=dias_ate_seg)
    sex_prox = seg_prox + timedelta(days=4)
    return seg_prox, sex_prox


def registrar_log(mensagem, nivel='INFO'):
    """Registra log no arquivo e no console."""
    log_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'logs', 'aplicacao.log')
    os.makedirs(os.path.dirname(log_path), exist_ok=True)
    timestamp = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    linha = f"{timestamp} - {nivel} - {mensagem}"
    try:
        with open(log_path, 'a', encoding='utf-8') as f:
            f.write(linha + '\n')
    except Exception as e:
        print(f"Erro ao registrar log: {e}")
    getattr(logger, nivel.lower(), logger.info)(mensagem)


def formatar_numero(n):
    """Formata número com separador de milhar brasileiro."""
    if n is None:
        return '0'
    return f"{n:,.0f}".replace(',', '.')


def get_role_label(role):
    """Retorna label legível para o nível de acesso."""
    labels = {
        'admin': 'Administrador',
        'gerente': 'Gerente',
        'user': 'Usuário'
    }
    return labels.get(role, role.capitalize())
