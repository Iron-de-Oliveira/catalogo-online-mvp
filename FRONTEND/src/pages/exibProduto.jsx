import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import api, { imagemProdutoUrl } from "../services/server";
import CarrosselProduto from "../components/CarrosselProduto";
import BotaoFavorito from "../components/BotaoFavorito";
import useListaDesejos from "../hooks/useListaDesejos";
import { NUMERO_WHATSAPP_LOJA } from "../utils/whatsapp";

import "../styles/exibProduto.css";

function listarFotos(produto) {
  if (!produto) return [];

  const lista = Array.isArray(produto.fotos)
    ? [...produto.fotos]
        .sort((a, b) => a.ordem - b.ordem)
        .map((item) => item.url)
    : [];

  if (produto.foto && !lista.includes(produto.foto)) {
    lista.unshift(produto.foto);
  }

  return [...new Set(lista)].filter(Boolean).map(imagemProdutoUrl);
}

export default function ExibProduto() {
  const navigate = useNavigate();
  const location = useLocation();
  const { produtosIds, pendentes, alternarFavorito } = useListaDesejos();

  const { id } = useParams();

  const [zoomSrc, setZoomSrc] = useState(null);

  const [mostrarAvisoCadastro, setMostrarAvisoCadastro] = useState(false);

  const [termoBusca, setTermoBusca] = useState("");

  const [produto, setProduto] = useState(null);

  const [relacionados, setRelacionados] = useState([]);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");
  const [perguntasData, setPerguntasData] = useState({
    produtoId: null,
    perguntas: [],
    erro: "",
    loading: true,
  });
  const [perguntaTexto, setPerguntaTexto] = useState("");
  const [enviandoPergunta, setEnviandoPergunta] = useState(false);
  const [mensagemPergunta, setMensagemPergunta] = useState("");
  const [erroEnvioPergunta, setErroEnvioPergunta] = useState("");

  const perguntasCarregadas = perguntasData.produtoId === Number(id);
  const perguntas = perguntasCarregadas ? perguntasData.perguntas : [];
  const carregandoPerguntas = !perguntasCarregadas || perguntasData.loading;
  const erroCarregarPerguntas = perguntasCarregadas ? perguntasData.erro : "";
  const ehAdministrador = Boolean(localStorage.getItem("administrador"));
  const clienteAutenticado = Boolean(localStorage.getItem("token") && !ehAdministrador);

  useEffect(() => {
    async function carregarProduto() {
      try {
        setLoading(true);

        // PRODUTO PRINCIPAL

        const response = await api.get(`/produtos/id/${id}`);

        const produtoAtual = response.data;

        setProduto(produtoAtual);

        // PRODUTOS RELACIONADOS

        const relacionadosResponse = await api.get(
          `/produtos/categoria/${produtoAtual.categoria}`
        );

        const produtosRelacionados =
          relacionadosResponse.data.filter(
            (item) => item.id !== produtoAtual.id
          );

        setRelacionados(produtosRelacionados);

      } catch (err) {

        console.error("Erro ao carregar produto:", err);

        setError("Não foi possível visualizar o produto.");

      } finally {

        setLoading(false);
      }
    }

    if (id) {
      carregarProduto();
    }

  }, [id]);

  useEffect(() => {
    let cancelado = false;
    api.get(`/perguntas/produto/${id}`)
      .then(({ data }) => {
        if (!cancelado) {
          setPerguntasData({
            produtoId: Number(id),
            perguntas: data,
            erro: "",
            loading: false,
          });
        }
      })
      .catch((requestError) => {
        console.error("Erro ao carregar perguntas do produto:", requestError);
        if (!cancelado) {
          setPerguntasData({
            produtoId: Number(id),
            perguntas: [],
            erro: "Não foi possível carregar as perguntas deste produto.",
            loading: false,
          });
        }
      });

    return () => {
      cancelado = true;
    };
  }, [id]);

  const precoAtual = useMemo(() => {
    return produto ? Number(produto.preco) : 0;
  }, [produto]);

  const precoAntigo = useMemo(() => {
    return precoAtual > 0
      ? (precoAtual * 1.2).toFixed(2)
      : "0.00";
  }, [precoAtual]);

  const estoqueIndisponivel = useMemo(() => {
    return produto && Number(produto.estoque) === 0;
  }, [produto]);

  const fotos = useMemo(() => listarFotos(produto), [produto]);

  function irParaProduto(produtoId) {
    navigate(`/produto/${produtoId}`);
  }

  function pesquisarProdutos(event) {
    event.preventDefault();
    const termo = termoBusca.trim();
    navigate(termo ? `/busca?q=${encodeURIComponent(termo)}` : "/busca");
  }

  async function enviarPergunta(event) {
    event.preventDefault();
    const token = localStorage.getItem("token");
    const administrador = localStorage.getItem("administrador");

    if (!token || administrador) {
      navigate("/login", { state: { from: location } });
      return;
    }

    setEnviandoPergunta(true);
    setMensagemPergunta("");
    setErroEnvioPergunta("");
    try {
      const { data } = await api.post(
        `/perguntas/produto/${produto.id}`,
        { pergunta: perguntaTexto },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setPerguntasData((atual) => ({
        produtoId: produto.id,
        perguntas: [data, ...(atual.produtoId === produto.id ? atual.perguntas : [])],
        erro: "",
        loading: false,
      }));
      setPerguntaTexto("");
      setMensagemPergunta("Sua pergunta foi enviada.");
    } catch (requestError) {
      console.error("Erro ao enviar pergunta:", requestError);
      setErroEnvioPergunta(
        requestError.response?.data?.error || "Não foi possível enviar sua pergunta."
      );
    } finally {
      setEnviandoPergunta(false);
    }
  }

  if (loading) {
    return (
      <div className="loading">
        Carregando produto...
      </div>
    );
  }

  if (error) {
    return (
      <div className="error">
        {error}
      </div>
    );
  }

  if (!produto) {
    return (
      <div className="error">
        Produto não encontrado.
      </div>
    );
  }

  // 🔵 NÚMERO DA LOJA - troque pelo número real (DDI + DDD + número, só dígitos)
  function finalizarCompraWhatsapp() {
    if (!produto) return;

    const link = window.location.href;

    const mensagem =
      `Olá! Tenho interesse em comprar o seguinte produto:\n\n` +
      `Produto: ${produto.nome}\n` +
      `Valor: R$ ${precoAtual.toFixed(2)}\n` +
      `Descrição: ${produto.descricao || "Sem descrição"}\n` +
      (produto.categoria ? `Categoria: ${produto.categoria}\n` : "") +
      `Link: ${link}\n\n` +
      `Gostaria de obter mais informações sobre a compra.`;

    const mensagemCodificada = encodeURIComponent(mensagem);

    const urlWhatsapp = `https://wa.me/${NUMERO_WHATSAPP_LOJA}?text=${mensagemCodificada}`;

    window.open(urlWhatsapp, "_blank");
  }

  function iniciarContatoWhatsapp() {
    if (localStorage.getItem("token")) {
      finalizarCompraWhatsapp();
      return;
    }

    setMostrarAvisoCadastro(true);
  }

  function fecharAvisoEContinuar() {
    setMostrarAvisoCadastro(false);
    finalizarCompraWhatsapp();
  }

  function compartilharProduto() {
    const link = window.location.href;

    if (navigator.share) {
      navigator.share({
        title: produto.nome,
        text: `Confira este produto: ${produto.nome}`,
        url: link
      });
    } else {
      navigator.clipboard.writeText(link);

      alert("Link do produto copiado!");
    }
  }

  return (
    <div className="showcase-container">

      <div className="produto-toolbar">
        <button
          type="button"
          className="back-button"
          aria-label="Voltar para a página inicial"
          onClick={() => navigate("/")}
        >
          ❮
        </button>

        <form className="produto-busca" onSubmit={pesquisarProdutos} role="search">
          <input
            type="search"
            value={termoBusca}
            onChange={(event) => setTermoBusca(event.target.value)}
            placeholder="Pesquisar produtos..."
            aria-label="Pesquisar produtos"
          />
          <button type="submit">Buscar</button>
        </form>

        <button
          type="button"
          className="wishlist-shortcut"
          aria-label="Abrir minha lista de desejos"
          title="Minha lista de desejos"
          onClick={() => navigate("/lista-desejos")}
        >
          ♡
        </button>
      </div>

      {/* TOPO */}

      <section className="product-view">

        {/* IMAGEM */}

        <div className="product-image">

          <CarrosselProduto
            key={produto.id}
            imagens={fotos}
            alt={produto.nome}
            onAbrir={setZoomSrc}
          />

        </div>

        {/* PAINEL */}

        <div className="product-panel">

          {/* ESQUERDA */}

          <div className="product-info">

            <h2>
              {produto.nome}
            </h2>
            <span className="old-price">
              De R$ {precoAntigo} por
            </span>

            <h1>
              R$ {precoAtual.toFixed(2)}
            </h1>

            <p className="stock-text">
              {produto.estoque > 0
                ? `Em estoque - ${produto.estoque}`
                : "Fora de estoque"}
            </p>

            <div className="whatsapp-area">

              <p>
                Finalize sua compra pelo Whatsapp
              </p>

              <button
                className="whatsapp-btn"
                onClick={iniciarContatoWhatsapp}
              >
                <img src="/whatsapp.png" alt="WhatsApp" />
              </button>
              <BotaoFavorito
                className="favorite-button--detalhe"
                favorito={produtosIds.has(produto.id)}
                carregando={pendentes.has(produto.id)}
                onClick={() => alternarFavorito(produto.id)}
              >
                {produtosIds.has(produto.id)
                  ? "Remover dos favoritos"
                  : "Adicionar à lista de desejos"}
              </BotaoFavorito>
              <button
                className="share-btn"
                onClick={compartilharProduto}
              >
                Compartilhar produto
              </button>

            </div>

          </div>

          {/* DIREITA */}

          <div className="details-box">

            <div>

              <p>
                {produto.descricao || produto.nome}
              </p>

            </div>

            <div
              className={`stock ${estoqueIndisponivel
                ? "unavailable"
                : ""
                }`}
            >

              <strong>

                {estoqueIndisponivel
                  ? "Encomende este móvel. "
                  : "Estoque disponível."}

              </strong>

              <p>

                {estoqueIndisponivel
                  ? "Este produto está temporariamente fora de estoque. Entre em contato com nosso vendedor no whatsapp para encomendar."
                  : "Personalize a entrega com nosso vendedor no whatsapp."}

              </p>

            </div>

          </div>

        </div>

      </section>

      {/* DIVISOR */}

      <div className="divider"></div>

      <section className="product-questions" aria-labelledby="questions-title">
        <div className="questions-heading">
          <h2 id="questions-title">Perguntas sobre este produto</h2>
          <p>Consulte as dúvidas de outros clientes ou envie sua pergunta.</p>
        </div>

        <form className="question-form" onSubmit={enviarPergunta}>
          {clienteAutenticado ? (
            <>
              <label htmlFor="product-question">Sua pergunta</label>
              <textarea
                id="product-question"
                value={perguntaTexto}
                onChange={(event) => setPerguntaTexto(event.target.value)}
                placeholder="Escreva sua dúvida sobre este produto..."
                minLength={5}
                maxLength={1000}
                required
                disabled={enviandoPergunta}
              />
              <div className="question-form-footer">
                <small>Sua pergunta ficará visível na página deste produto.</small>
                <button type="submit" disabled={enviandoPergunta || carregandoPerguntas}>
                  {enviandoPergunta ? "Enviando..." : "Enviar pergunta"}
                </button>
              </div>
              {mensagemPergunta && <p className="question-success" role="status">{mensagemPergunta}</p>}
              {erroEnvioPergunta && <p className="question-error" role="alert">{erroEnvioPergunta}</p>}
            </>
          ) : (
            <div className="question-login">
              <p>
                {ehAdministrador
                  ? "Para enviar uma pergunta, entre com uma conta de cliente."
                  : "Entre ou cadastre-se para perguntar sobre este produto."}
              </p>
              <button
                type="button"
                onClick={() => navigate("/login", { state: { from: location } })}
              >
                {ehAdministrador ? "Entrar como cliente" : "Entrar ou cadastrar"}
              </button>
            </div>
          )}
        </form>

        <div className="questions-list" aria-live="polite">
          {carregandoPerguntas ? (
            <p>Carregando perguntas...</p>
          ) : erroCarregarPerguntas ? (
            <p className="question-error" role="alert">{erroCarregarPerguntas}</p>
          ) : perguntas.length === 0 ? (
            <p className="questions-empty">Ainda não há perguntas para este produto.</p>
          ) : (
            perguntas.map((item) => (
              <article className="question-item" key={item.id}>
                <p className="question-author">
                  {item.usuario.nome} perguntou
                  <time dateTime={item.criadaEm}>
                    {new Date(item.criadaEm).toLocaleDateString("pt-BR")}
                  </time>
                </p>
                <p className="question-text">{item.pergunta}</p>
                {item.resposta ? (
                  <div className="question-answer">
                    <strong>Resposta da loja</strong>
                    <p>{item.resposta}</p>
                  </div>
                ) : (
                  <p className="question-pending">Aguardando resposta da loja</p>
                )}
              </article>
            ))
          )}
        </div>
      </section>

      <div className="divider"></div>

      {/* RELACIONADOS */}

      <section className="related-products-container">

        <div className="products-grid">

          {relacionados.length === 0 ? (

            <p className="no-related">
              Nenhum produto relacionado encontrado.
            </p>

          ) : (

            relacionados.map((item) => (

              <div
                className="product-card"
                key={item.id}
              >
                <img
                  src={imagemProdutoUrl(item.foto)}
                  alt={item.nome}
                  className="related-clickable-image"
                  onClick={() => irParaProduto(item.id)}
                />

                <p className="product-name">
                  {item.nome}
                </p>

                                <div className="card-footer">

                  <span>
                    R$ {Number(item.preco).toFixed(2)}
                  </span>

                  <button
                    type="button"
                    onClick={() => irParaProduto(item.id)}
                  >
                    Ver Mais
                  </button>

                </div>

              </div>

            ))

          )}

        </div>

      </section>

      {/* MODAL DE ZOOM DA IMAGEM */}

      {zoomSrc && (
        <div
          className="zoom-overlay"
          onClick={() => setZoomSrc(null)}
          role="button"
          tabIndex={0}
          aria-label="Fechar visualização ampliada"
          onKeyDown={(event) => {
            if (event.key === "Escape" || event.key === "Enter") {
              setZoomSrc(null);
            }
          }}
        >
          <img
            src={zoomSrc}
            alt={produto.nome}
            className="zoom-image"
            onClick={(event) => event.stopPropagation()}
          />
        </div>
      )}

      {mostrarAvisoCadastro && (
        <div className="cadastro-modal-overlay">
          <section
            className="cadastro-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cadastro-modal-titulo"
            aria-describedby="cadastro-modal-descricao"
          >
            <button
              type="button"
              className="cadastro-modal-fechar"
              onClick={fecharAvisoEContinuar}
              aria-label="Fechar aviso e continuar para o WhatsApp"
            >
              ×
            </button>
            <h2 id="cadastro-modal-titulo">Receba novidades e promoções</h2>
            <p id="cadastro-modal-descricao">
              Cadastre-se com seu e-mail para receber descontos e ofertas
              futuras. Você também pode seguir direto para o WhatsApp.
            </p>
            <button
              type="button"
              className="cadastro-modal-cadastrar"
              onClick={() => navigate("/login?modo=cadastro")}
            >
              Cadastrar com e-mail
            </button>
            <button
              type="button"
              className="cadastro-modal-login"
              onClick={() => navigate("/login")}
            >
              Já tenho cadastro — fazer login
            </button>
          </section>
        </div>
      )}

    </div>
  );
}