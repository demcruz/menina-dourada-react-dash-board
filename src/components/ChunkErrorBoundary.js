import React from 'react';

/**
 * ErrorBoundary que captura falhas de carregamento de chunk (ChunkLoadError)
 * e outros erros de renderização das páginas lazy. Em vez de deixar a tela
 * travada em "Carregando..." ou em branco, mostra uma mensagem amigável com
 * um botão para recarregar o app (buscando o index.html/chunks atualizados).
 */
class ChunkErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    // Log para diagnóstico no console do navegador
    console.error('ChunkErrorBoundary capturou um erro:', error, info);
  }

  handleReload = () => {
    // Limpa flags de reload de chunk e recarrega buscando assets novos
    try {
      Object.keys(window.sessionStorage)
        .filter((k) => k.startsWith('chunk-reload:'))
        .forEach((k) => window.sessionStorage.removeItem(k));
    } catch (_) {
      /* sessionStorage pode estar indisponível em modo restrito */
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            height: '100vh',
            gap: '16px',
            fontFamily: 'Inter, system-ui, sans-serif',
            color: '#3d2c1e',
            background: '#f5e9dc',
            padding: '24px',
            textAlign: 'center'
          }}
        >
          <h2 style={{ margin: 0 }}>Não foi possível carregar esta página</h2>
          <p style={{ margin: 0, maxWidth: 420 }}>
            O app foi atualizado ou houve uma falha de conexão ao carregar parte
            da página. Recarregue para continuar.
          </p>
          <button
            type="button"
            onClick={this.handleReload}
            style={{
              padding: '10px 20px',
              borderRadius: 8,
              border: 'none',
              background: '#c9a227',
              color: '#fff',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            Recarregar
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ChunkErrorBoundary;
