# app.py - Aplicação Principal
import os
import sys
import json
import logging
from datetime import datetime

from flask import Flask, session, redirect, url_for, request, send_file, flash
from flask_login import LoginManager, login_required, current_user
from flask_socketio import SocketIO
import threading as _thr

import dash
from dash import dcc, html, Input, Output, State, callback, ALL, ctx
import dash_bootstrap_components as dbc

# Garante que o diretório do projeto está no path
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, BASE_DIR)

# ============================================================
# LOGGING
# ============================================================
log_dir = os.path.join(BASE_DIR, 'logs')
os.makedirs(log_dir, exist_ok=True)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler(os.path.join(log_dir, 'aplicacao.log'), encoding='utf-8'),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger(__name__)

# ============================================================
# CONFIGURAÇÃO
# ============================================================
config_path = os.path.join(BASE_DIR, 'config.json')
with open(config_path, 'r', encoding='utf-8') as f:
    config = json.load(f)

# ============================================================
# FLASK SERVER
# ============================================================
server = Flask(__name__)
server.config['SECRET_KEY'] = config.get('SECRET_KEY', 'dev-secret-key')

# ============================================================
# SOCKET IO
# ============================================================
socketio = SocketIO(server, cors_allowed_origins='*', async_mode='threading')

# ============================================================
# FLASK-LOGIN
# ============================================================
login_manager = LoginManager()
login_manager.init_app(server)
login_manager.login_view = 'auth.login'


class User:
    """Classe User compatível com Flask-Login."""
    def __init__(self, user_data):
        self.id = str(user_data.get('id'))
        self.username = user_data.get('username', '')
        self.role = user_data.get('role', 'user')
        self.nome = user_data.get('nome', '')
        self.email = user_data.get('email', '')
        self.ativo = user_data.get('ativo', True)

    def get_id(self):
        return self.id

    @property
    def is_authenticated(self):
        return True

    @property
    def is_active(self):
        return self.ativo

    @property
    def is_anonymous(self):
        return False


@login_manager.user_loader
def load_user(user_id):
    try:
        users_file = os.path.join(BASE_DIR, 'users.json')
        with open(users_file, 'r', encoding='utf-8') as f:
            users = json.load(f)
        for u in users.values():
            if str(u.get('id')) == user_id:
                return User(u)
    except Exception as e:
        logger.error(f"Erro ao carregar usuário: {e}")
    return None


# ============================================================
# AUTH GUARD - Protege rotas Dash exceto login
# ============================================================
@server.before_request
def auth_guard():
    # Rotas liberadas
    allowed = ('/auth', '/assets', '/_dash-', '/socket.io', '/favicon', '/health', '/api/')
    if request.path.startswith(allowed):
        return None
    # Arquivos estáticos
    if request.path.endswith(('.ico', '.png', '.jpg', '.css', '.js')):
        return None
    # Se não autenticado, redireciona para login
    if not current_user.is_authenticated:
        from flask_login import login_required as _lr
        return redirect(url_for('auth.login'))
    return None


# ============================================================
# FLASK ROUTES
# ============================================================
@server.route('/health')
def health():
    return {'status': 'ok', 'time': datetime.now().isoformat()}


@server.route('/api/notifications')
@login_required
def get_notifications():
    from components.notifications import notification_manager
    return {'notifications': notification_manager.get_all(30)}


@server.route('/api/gerar-pdf', methods=['POST'])
@login_required
def gerar_pdf():
    from components.reports import report_generator
    from components.dashboard import _carregar_dados_pedidos
    df = _carregar_dados_pedidos()
    if df.empty:
        return {'error': 'Nenhum dado disponível'}, 400
    path = report_generator.generate_pdf(df)
    if path and os.path.exists(path):
        return send_file(path, as_attachment=True, download_name=os.path.basename(path))
    return {'error': 'Erro ao gerar PDF'}, 500


@server.route('/api/executar-automacao', methods=['POST'])
@login_required
def api_executar_automacao():
    if current_user.role not in ('admin', 'gerente'):
        return {'error': 'Sem permissão'}, 403
    try:
        from scripts.automacao import processar_pedidos
        from components.notifications import notificar_processo_iniciado, notificar_processo_concluido, notificar_erro
        notificar_processo_iniciado()
        resultado = processar_pedidos()
        if resultado['success']:
            notificar_processo_concluido(resultado['total'], resultado['ignorados'])
            socketio.emit('automacao_update', resultado)
            return resultado
        else:
            notificar_erro(resultado['mensagem'])
            return resultado, 400
    except Exception as e:
        logger.error(f"Erro automação: {e}")
        return {'error': str(e)}, 500


# ============================================================
# DASH APP
# ============================================================
app = dash.Dash(
    __name__,
    server=server,
    external_stylesheets=[
        dbc.themes.BOOTSTRAP,
        'https://cdn.jsdelivr.net/npm/bootstrap-icons@1.10.0/font/bootstrap-icons.css'
    ],
    suppress_callback_exceptions=True,
    url_base_pathname='/',
    meta_tags=[
        {'name': 'viewport', 'content': 'width=device-width, initial-scale=1'}
    ]
)
app.title = 'Automação de Pedidos - Polyexcel'

# ============================================================
# IMPORT COMPONENTS
# ============================================================
from components.auth import auth_bp
from components.dashboard import create_dashboard_layout, register_dashboard_callbacks
from components.logs import create_log_layout, register_log_callbacks
from components.notifications import notification_manager

server.register_blueprint(auth_bp)

# ============================================================
# NAVBAR
# ============================================================
def _create_navbar():
    # Usa session em vez de current_user para compatibilidade Windows
    user_name = session.get('user_name', 'Usuário')
    user_role = session.get('user_role', 'user')
    role_labels = {'admin': 'Administrador', 'gerente': 'Gerente', 'user': 'Usuário'}
    role_display = role_labels.get(user_role, user_role.capitalize())

    return dbc.Navbar(
        dbc.Container([
            dbc.Row([
                dbc.Col([
                    html.Span([
                        html.I(className='bi bi-box-seam me-2', style={'fontSize': '20px'}),
                        html.Span('Automação de Pedidos', style={'fontWeight': 700, 'fontSize': '18px'})
                    ], className='navbar-brand text-white')
                ], width='auto'),
                dbc.Col([
                    dbc.Nav([
                        dbc.NavItem(dbc.NavLink(
                            [html.I(className='bi bi-grid-1x2 me-1'), 'Dashboard'],
                            href='/', id='nav-dashboard'
                        )),
                        dbc.NavItem(dbc.NavLink(
                            [html.I(className='bi bi-terminal me-1'), 'Logs'],
                            href='/logs', id='nav-logs'
                        )),
                        dbc.NavItem(dbc.NavLink(
                            [html.I(className='bi bi-file-earmark-pdf me-1'), 'PDF'],
                            href='/reports', id='nav-reports'
                        )),
                    ], navbar=True, className='ms-auto me-3')
                ], width='auto'),
                dbc.Col([
                    dbc.DropdownMenu(
                        [html.Span(user_name, style={'fontWeight': 500}),
                         html.Small(f' ({role_display})', className='text-light ms-1')],
                        label=True,
                        color='link',
                        menu_variant='dark',
                        children=[
                            dbc.DropdownMenuItem('Meu Perfil', header=True),
                            dbc.DropdownMenuItem(f'Nível: {role_display}', disabled=True),
                            dbc.DropdownMenuItem(divider=True),
                            dbc.DropdownMenuItem('Sair', href='/auth/logout'),
                        ],
                        align='end',
                        className='text-white',
                        toggleClassName='text-white text-decoration-none'
                    )
                ], width='auto', style={'maxWidth': '200px'})
            ], align='center', className='g-2 w-100')
        ], fluid=True),
        color='#302b63',
        dark=True,
        className='shadow-sm'
    )


# ============================================================
# MODAL DE ALTERAR SENHA
# ============================================================
password_modal = dbc.Modal([
    dbc.ModalHeader(dbc.ModalTitle('Alterar Senha'), close_button=True),
    dbc.ModalBody([
        dbc.Label('Senha Atual'),
        dbc.Input(id='old_password', type='password', className='mb-3'),
        dbc.Label('Nova Senha'),
        dbc.Input(id='new_password', type='password', className='mb-3'),
        dbc.Label('Confirmar Nova Senha'),
        dbc.Input(id='confirm_password', type='password'),
    ]),
    dbc.ModalFooter([
        dbc.Button('Cancelar', id='btn-cancel-password', color='secondary', className='me-2'),
        dbc.Button('Salvar', id='btn-save-password', color='primary'),
    ])
], id='modal-password', centered=True, backdrop=True)


# ============================================================
# LAYOUT PRINCIPAL
# ============================================================
app.layout = html.Div([
    dcc.Location(id='url', refresh=False),
    html.Div(id='app-shell'),
    password_modal,
    html.Div(id='notification-container', className='notification-container'),
])


# ============================================================
# DASH CALLBACKS - Roteamento de páginas
# ============================================================
@app.callback(
    Output('app-shell', 'children'),
    [Input('url', 'pathname')]
)
def display_page(pathname):
    # Verifica autenticação via session (mais confiável em callbacks Dash)
    if not session.get('user_name'):
        return html.Div()

    # Monta conteúdo da página
    if pathname == '/logs':
        content = create_log_layout()
    elif pathname == '/reports':
        content = _reports_page()
    else:
        content = create_dashboard_layout()

    page = html.Div([
        _create_navbar(),
        dbc.Container([content], fluid=True, className='px-4 py-3'),
        html.Footer(
            'Polyexcel Comércio de Plásticos Ltda | Sistema de Automação de Pedidos',
            className='text-center text-muted py-3',
            style={'fontSize': '12px'}
        )
    ])

    return page


def _reports_page():
    return html.Div([
        dbc.Row([
            dbc.Col([
                html.H4('Relatórios', className='mb-3'),
                html.P('Gere relatórios profissionais em PDF com os dados dos pedidos.')
            ])
        ]),
        dbc.Row([
            dbc.Col(lg=6, md=12)([
                dbc.Card([
                    dbc.CardBody([
                        html.H5('Relatório Completo', className='mb-3'),
                        html.P('Inclui métricas, gráficos e tabela de pedidos.'),
                        dbc.Button(
                            [html.I(className='bi bi-file-earmark-pdf me-2'), 'Gerar PDF'],
                            id='btn-gerar-pdf', color='primary', className='mt-2'
                        ),
                        html.Span(id='pdf-status', className='ms-3')
                    ])
                ], className='shadow-sm mb-4')
            ]),
            dbc.Col(lg=6, md=12)([
                dbc.Card([
                    dbc.CardBody([
                        html.H5('Opções de Exportação', className='mb-3'),
                        html.P('Escolha o período para o relatório:'),
                        dcc.Dropdown(
                            id='report-periodo',
                            options=[
                                {'label': 'Último Mês', 'value': '30d'},
                                {'label': 'Último Trimestre', 'value': '90d'},
                                {'label': 'Último Ano', 'value': '365d'},
                            ],
                            value='90d', clearable=False
                        ),
                        dcc.Dropdown(
                            id='report-tipo',
                            options=[
                                {'label': 'Todos os Itens', 'value': 'all'},
                                {'label': 'Apenas EMB', 'value': 'EMB'},
                                {'label': 'Apenas MPG', 'value': 'MPG'},
                            ],
                            value='all', clearable=False, className='mt-2'
                        ),
                    ])
                ], className='shadow-sm mb-4')
            ])
        ]),
        dbc.Row([
            dbc.Col([
                dbc.Card([
                    dbc.CardHeader(html.H5('Últimos Relatórios Gerados', className='mb-0')),
                    dbc.CardBody([html.Div(id='lista-relatorios')])
                ], className='shadow-sm')
            ])
        ])
    ])


# Callback para gerar PDF
@app.callback(
    Output('pdf-status', 'children'),
    [Input('btn-gerar-pdf', 'n_clicks')],
    [State('report-periodo', 'value'), State('report-tipo', 'value')],
    prevent_initial_call=True
)
def gerar_pdf_callback(n_clicks, periodo, tipo):
    if not n_clicks:
        return dash.no_update
    try:
        from components.reports import report_generator
        from components.dashboard import _carregar_dados_pedidos, _aplicar_filtros
        df = _carregar_dados_pedidos()
        if df.empty:
            return html.Span('Nenhum dado disponível.', className='text-warning')
        df_f = _aplicar_filtros(df, periodo, tipo, None, 'all', None, None)
        path = report_generator.generate_pdf(df_f)
        if path and os.path.exists(path):
            return html.A([
                html.I(className='bi bi-check-circle-fill text-success me-1'),
                'Download: ', os.path.basename(path)
            ], href=f'/api/download-pdf?file={os.path.basename(path)}',
               className='text-decoration-none', target='_blank')
        return html.Span('Erro ao gerar PDF.', className='text-danger')
    except Exception as e:
        return html.Span(f'Erro: {str(e)}', className='text-danger')


# Lista de relatórios
@app.callback(
    Output('lista-relatorios', 'children'),
    [Input('btn-gerar-pdf', 'n_clicks')]
)
def listar_relatorios(n):
    rel_dir = os.path.join(BASE_DIR, 'relatorios')
    if not os.path.exists(rel_dir):
        return html.P('Nenhum relatório gerado.', className='text-muted text-center mt-3')

    arqs = sorted([f for f in os.listdir(rel_dir) if f.endswith('.pdf')], reverse=True)
    if not arqs:
        return html.P('Nenhum relatório gerado.', className='text-muted text-center mt-3')

    rows = []
    for a in arqs[:10]:
        path = os.path.join(rel_dir, a)
        mtime = datetime.fromtimestamp(os.path.getmtime(path)).strftime('%d/%m/%Y %H:%M')
        size = os.path.getsize(path)
        size_str = f'{size/1024:.1f} KB' if size > 1024 else f'{size} B'
        rows.append(html.Tr([
            html.Td(html.A(a, href=f'/api/download-pdf?file={a}', className='text-decoration-none fw-bold'),
                   style={'fontSize': '13px'}),
            html.Td(mtime, style={'fontSize': '13px'}),
            html.Td(size_str, style={'fontSize': '13px'}),
            html.Td(html.A([
                html.I(className='bi bi-download me-1'), 'Baixar'
            ], href=f'/api/download-pdf?file={a}', className='btn btn-sm btn-outline-primary'), className='text-center')
        ]))

    return dbc.Table([
        html.Thead(html.Tr([
            html.Th('Arquivo'), html.Th('Data'), html.Th('Tamanho'), html.Th('', style={'width': '100px'})
        ])),
        html.Tbody(rows)
    ], bordered=True, striped=True, hover=True, size='sm')


# Download PDF
@server.route('/api/download-pdf')
@login_required
def download_pdf():
    filename = request.args.get('file', '')
    if not filename or '..' in filename:
        return 'Arquivo inválido', 400
    path = os.path.join(BASE_DIR, 'relatorios', filename)
    if os.path.exists(path):
        return send_file(path, as_attachment=True, download_name=filename)
    return 'Arquivo não encontrado', 404


# Modal senha
@app.callback(
    [Output('modal-password', 'is_open'), Output('modal-password', 'children')],
    [Input('btn-save-password', 'n_clicks'), Input('btn-cancel-password', 'n_clicks')],
    [State('modal-password', 'is_open'),
     State('old_password', 'value'), State('new_password', 'value'), State('confirm_password', 'value')],
    prevent_initial_call=True
)
def save_password(save_click, cancel_click, is_open, old_pw, new_pw, confirm_pw):
    if not is_open:
        return dash.no_update, dash.no_update

    # Se clicou cancelar, fecha
    triggered = ctx.triggered_id
    if triggered == 'btn-cancel-password':
        return False, dash.no_update

    # Validações
    if not old_pw or not new_pw or not confirm_pw:
        return True, dbc.ModalBody([html.P('Preencha todos os campos.', className='text-danger')])
    if new_pw != confirm_pw:
        return True, dbc.ModalBody([html.P('As senhas não coincidem.', className='text-danger')])
    if len(new_pw) < 6:
        return True, dbc.ModalBody([html.P('Mínimo 6 caracteres.', className='text-danger')])

    from components.auth import get_user_manager
    um = get_user_manager()
    ok, msg = um.change_password(current_user.username, old_pw, new_pw)
    if ok:
        return False, dash.no_update
    else:
        return True, dbc.ModalBody([html.P(msg, className='text-danger')])


# ============================================================
# REGISTRAR CALLBACKS DOS COMPONENTES
# ============================================================
register_dashboard_callbacks(app)
register_log_callbacks(app)


# ============================================================
# SOCKET IO EVENTS
# ============================================================
@socketio.on('connect')
def handle_connect():
    logger.info(f'Cliente Socket.IO conectado')
    notifs = notification_manager.get_all(20)
    from flask_socketio import emit
    emit('initial_notifications', notifs)


@socketio.on('disconnect')
def handle_disconnect():
    logger.info(f'Cliente Socket.IO desconectado')


# ============================================================
# INICIALIZAÇÃO
# ============================================================
if __name__ == '__main__':
    # Criar diretórios
    for d in ['logs', 'database', 'relatorios', 'dados/arquivos excel filtrado']:
        os.makedirs(os.path.join(BASE_DIR, d), exist_ok=True)

    logger.info('=' * 60)
    logger.info('Sistema de Automação de Pedidos - Iniciando')
    logger.info(f'Diretório: {BASE_DIR}')
    logger.info(f'Acesse: http://localhost:{config.get("PORT", 8050)}')
    logger.info(f'Login: admin / Admin@123')
    logger.info('=' * 60)

    # Garantir dados de exemplo
    dados_path = os.path.join(BASE_DIR, 'dados', 'PEDIDOS DE COMPRAS GERAL.xlsx')
    if not os.path.exists(dados_path):
        logger.info('Gerando dados de exemplo...')
        from scripts.gerar_dados import gerar_dados_exemplo
        gerar_dados_exemplo()

    # Iniciar servidor
    try:
        socketio.run(
            server,
            host=config.get('HOST', '0.0.0.0'),
            port=config.get('PORT', 8050),
            debug=config.get('DEBUG', False),
            use_reloader=False,
            allow_unsafe_werkzeug=True
        )
    except KeyboardInterrupt:
        logger.info('Aplicação interrompida pelo usuário.')
    except Exception as e:
        logger.error(f'Erro ao iniciar: {e}')
