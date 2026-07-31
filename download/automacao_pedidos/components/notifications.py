# components/notifications.py
from datetime import datetime
import logging

logger = logging.getLogger(__name__)


class NotificationManager:
    """Gerenciador de notificações em memória."""

    def __init__(self, max_notifications=100):
        self.notifications = []
        self.max_notifications = max_notifications

    def send(self, tipo, titulo, mensagem):
        """Registra uma notificação. Tipos: success, warning, error, info."""
        notif = {
            'id': len(self.notifications) + 1,
            'tipo': tipo,
            'titulo': titulo,
            'mensagem': mensagem,
            'data': datetime.now().strftime('%d/%m/%Y %H:%M:%S'),
        }
        self.notifications.append(notif)
        if len(self.notifications) > self.max_notifications:
            self.notifications = self.notifications[-self.max_notifications:]
        logger.info(f"Notificação [{tipo}]: {titulo}")
        return notif

    def get_all(self, limit=50):
        return self.notifications[-limit:]

    def clear(self):
        self.notifications = []


# Instância global
notification_manager = NotificationManager()


def notificar_processo_iniciado():
    return notification_manager.send('info', 'Processo Iniciado',
                                      'A automação de pedidos foi iniciada.')


def notificar_processo_concluido(registros, ignorados):
    return notification_manager.send('success', 'Processo Concluído',
                                      f'{registros} pedidos encontrados. {ignorados} ignorados.')


def notificar_erro(erro):
    return notification_manager.send('error', 'Erro no Processamento', str(erro))


def notificar_arquivo_gerado(nome):
    return notification_manager.send('info', 'Arquivo Gerado', nome)


def notificar_email_enviado():
    return notification_manager.send('success', 'E-mail Enviado',
                                      'E-mail com pedidos enviado com sucesso.')
