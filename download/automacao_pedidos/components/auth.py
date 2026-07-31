# components/auth.py
import os
import json
import bcrypt
import logging
from datetime import datetime
from flask import Blueprint, render_template, request, redirect, url_for, flash, session, current_app
from flask_login import login_user, logout_user, login_required, current_user

logger = logging.getLogger(__name__)

auth_bp = Blueprint('auth', __name__, url_prefix='/auth')


class UserManager:
    """Gerenciador de usuários com persistência em JSON."""

    def __init__(self, users_file=None):
        if users_file is None:
            users_file = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'users.json')
        self.users_file = users_file
        self.users = self._load_users()

    def _load_users(self):
        if os.path.exists(self.users_file):
            try:
                with open(self.users_file, 'r', encoding='utf-8') as f:
                    return json.load(f)
            except (json.JSONDecodeError, IOError) as e:
                logger.error(f"Erro ao carregar usuários: {e}")
        return self._create_default_users()

    def _create_default_users(self):
        hashed = bcrypt.hashpw('Admin@123'.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')
        default_users = {
            'admin': {
                'id': 1,
                'username': 'admin',
                'password': hashed,
                'role': 'admin',
                'nome': 'Administrador',
                'email': 'admin@polyexcel.com.br',
                'ativo': True,
                'ultimo_acesso': None
            },
            'victor.paixao': {
                'id': 2,
                'username': 'victor.paixao',
                'password': hashed,
                'role': 'gerente',
                'nome': 'Victor Paixão',
                'email': 'victor.paixao@polyexcel.com.br',
                'ativo': True,
                'ultimo_acesso': None
            }
        }
        self._save_users(default_users)
        return default_users

    def _save_users(self, users=None):
        data = users or self.users
        with open(self.users_file, 'w', encoding='utf-8') as f:
            json.dump(data, f, indent=2, ensure_ascii=False)

    def authenticate(self, username, password):
        user = self.users.get(username)
        if user and user.get('ativo'):
            try:
                if bcrypt.checkpw(password.encode('utf-8'), user['password'].encode('utf-8')):
                    # Atualizar último acesso
                    user['ultimo_acesso'] = datetime.now().strftime('%d/%m/%Y %H:%M')
                    self._save_users()
                    return user
            except Exception as e:
                logger.error(f"Erro ao verificar senha: {e}")
        return None

    def create_user(self, username, password, role='user', nome='', email=''):
        if username in self.users:
            return False, 'Usuário já existe'
        max_id = max((u.get('id', 0) for u in self.users.values()), default=0) + 1
        self.users[username] = {
            'id': max_id,
            'username': username,
            'password': bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8'),
            'role': role,
            'nome': nome,
            'email': email,
            'ativo': True,
            'ultimo_acesso': None
        }
        self._save_users()
        return True, 'Usuário criado com sucesso'

    def change_password(self, username, old_password, new_password):
        user = self.users.get(username)
        if not user:
            return False, 'Usuário não encontrado'
        try:
            if not bcrypt.checkpw(old_password.encode('utf-8'), user['password'].encode('utf-8')):
                return False, 'Senha atual incorreta'
            user['password'] = bcrypt.hashpw(new_password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')
            self._save_users()
            return True, 'Senha alterada com sucesso'
        except Exception as e:
            return False, f'Erro ao alterar senha: {e}'

    def get_all_users(self):
        return self.users

    def toggle_user_active(self, username):
        user = self.users.get(username)
        if not user:
            return False
        user['ativo'] = not user.get('ativo', True)
        self._save_users()
        return True


def get_user_manager():
    """Factory para obter instância do UserManager."""
    return UserManager()


@auth_bp.route('/login', methods=['GET', 'POST'])
def login():
    if request.method == 'POST':
        username = request.form.get('username', '').strip()
        password = request.form.get('password', '')
        remember = bool(request.form.get('remember'))

        if not username or not password:
            flash('Preencha todos os campos.', 'danger')
            return render_template('login.html')

        um = get_user_manager()
        user_data = um.authenticate(username, password)

        if user_data:
            # Importar User do app.py para evitar circular import
            from app import User
            user = User(user_data)
            login_user(user, remember=remember)
            session['user_name'] = user_data['nome']
            session['user_role'] = user_data['role']
            logger.info(f"Login realizado: {username} ({user_data['role']}) - IP: {request.remote_addr}")
            next_page = request.args.get('next')
            return redirect(next_page or '/')
        else:
            logger.warning(f"Tentativa de login falhou: {username} - IP: {request.remote_addr}")
            flash('Usuário ou senha inválidos!', 'danger')

    return render_template('login.html')


@auth_bp.route('/logout')
def logout():
    if current_user.is_authenticated:
        username = current_user.username
        logger.info(f"Logout: {username}")
    logout_user()
    session.clear()
    return redirect(url_for('auth.login'))


@auth_bp.route('/change-password', methods=['POST'])
@login_required
def change_password():
    old_password = request.form.get('old_password', '')
    new_password = request.form.get('new_password', '')
    confirm_password = request.form.get('confirm_password', '')

    if not new_password or not confirm_password:
        flash('Preencha todos os campos.', 'danger')
        return redirect('/')

    if new_password != confirm_password:
        flash('As senhas não coincidem!', 'danger')
        return redirect('/')

    if len(new_password) < 6:
        flash('A nova senha deve ter no mínimo 6 caracteres.', 'danger')
        return redirect('/')

    um = get_user_manager()
    success, msg = um.change_password(current_user.username, old_password, new_password)

    if success:
        flash(msg, 'success')
    else:
        flash(msg, 'danger')
    return redirect('/')
