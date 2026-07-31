# scripts/gerar_dados.py
"""Gera dados de exemplo para testar o sistema."""
import os
import random
import pandas as pd
from datetime import datetime, timedelta


def gerar_dados_exemplo():
    """Gera um arquivo Excel de exemplo com pedidos de compras."""
    base_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'dados')
    os.makedirs(base_dir, exist_ok=True)

    fornecedores = [
        'Plastiforte Ind. e Com.', 'BR Embalagens Ltda', 'Megaplast Soluções',
        'Polipack S.A.', 'Embaltec do Brasil', 'Resinplast Com. Plásticos',
        'Plastiglas Industrial', 'Novapack Embalagens', 'Termopack do Nordeste',
        'Quality Plásticos', 'Innovapack Soluções', 'Flexoplast Indústria',
        'Ecoembalagens Ltda', 'Polyform Comércio', 'Plastiman Distribuidora'
    ]

    descricoes_emb = [
        'Sacola PP 40x60 branco', 'Sacola PEAD 50x70 transparente',
        'Film stretch 500mm x 100m', 'Caixa plástica 40L verde',
        'Tampa PP para frasco 500ml', 'Embalagem termoencolhivel PVC',
        'Bobina PEAD 300mm', 'Sacola impressa 35x50',
        'Frasco PET 1L transparente', 'Rolo de bolha 1m x 100m',
        'Embalagem vácuo 200x300', 'Palete plástico 1200x1000',
        'Lona PEAD 6m largura', 'Copo PP 200ml cristal',
        'Fita adesiva 50mm x 100m'
    ]

    descricoes_mpg = [
        'Resina PP homopolímero H501', 'Resina PEAD GN055',
        'Masterbatch branco PP', 'Masterbatch azul PE',
        'Pigmento verde concentrado', 'Aditivo anti-UV para PE',
        'Carga mineral CaCO3 2um', 'Polietileno LD 2426H',
        'Polipropileno copolímero', 'Resina PET vírgem',
        'Pebax elastômero', 'EVA copolímero 28%',
        'Nylon 6 granulado', 'ABS injection molding',
        'Estabilizante térmico PP'
    ]

    pedidos = []
    pedido_num = 1900000

    for semanas_atras in range(16):
        semana_inicio = datetime.now() - timedelta(weeks=semanas_atras)

        n_pedidos = random.randint(15, 45)

        for _ in range(n_pedidos):
            pedido_num += 1
            tipo = random.choice(['EMB', 'EMB', 'EMB', 'MPG', 'MPG'])  # 60% EMB, 40% MPG

            if tipo == 'EMB':
                descricao = random.choice(descricoes_emb)
            else:
                descricao = random.choice(descricoes_mpg)

            fornecedor = random.choice(fornecedores)
            dia_entrega = semana_inicio + timedelta(days=random.randint(0, 6))
            quantidade = random.randint(10, 5000)

            pedidos.append({
                'N do Pedido': f'{pedido_num}',
                'Fornecedor': fornecedor,
                'Item': tipo,
                'Dscription': descricao,
                'Dt Entrega': dia_entrega.strftime('%d/%m/%Y'),
                'Quantidade': quantidade,
                'Unidade': random.choice(['UN', 'KG', 'ROL', 'PCT']),
                'Valor Unit.': round(random.uniform(0.50, 150.00), 2),
                'Moeda': 'BRL'
            })

    df = pd.DataFrame(pedidos)

    # Salvar na pasta base (simulando o arquivo do SAP)
    nome_arquivo = 'PEDIDOS DE COMPRAS GERAL.xlsx'
    caminho = os.path.join(base_dir, nome_arquivo)
    df.to_excel(caminho, index=False, engine='openpyxl')
    print(f'Dados gerados: {len(pedidos)} pedidos em {caminho}')

    # Também salvar um backup mais antigo
    caminho_backup = os.path.join(base_dir, f'PEDIDOS DE COMPRAS GERAL_backup.xlsx')
    df_backup = df[df['Item'] == 'EMB'].head(100)
    df_backup.to_excel(caminho_backup, index=False, engine='openpyxl')

    return caminho


if __name__ == '__main__':
    gerar_dados_exemplo()
