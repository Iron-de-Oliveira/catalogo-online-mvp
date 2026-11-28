import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import api, { imagemProdutoUrl } from "../services/server";
import CarrosselProduto from "../components/CarrosselProduto";
import "../styles/paginaAdministracao.css";

const MAX_FOTOS = 10;
const CAMPO_FOTO_PRINCIPAL = "foto";
const CAMPO_FOTOS_EXTRAS = "fotos";

function listarFotos(produto) {
  if (!produto) return [];

  const fotos = Array.isArray(produto.fotos)
    ? [...produto.fotos]
        .sort((a, b) => a.ordem - b.ordem)
        .map((item) => item.url)
    : [];

  if (produto.foto && !fotos.includes(produto.foto)) {
    fotos.unshift(produto.foto);
  }

  return [...new Set(fotos)].filter(Boolean).map(imagemProdutoUrl);
}

export default function PaginaAdministracao() {
  const navigate = useNavigate();

  const [modo, setModo] = useState("catalogo");
  const [produtos, setProdutos] = useState([]);
  const [busca, setBusca] = useState("");
  const [categoriaFiltro, setCategoriaFiltro] = useState("");
  const [produtoSelecionado, setProdutoSelecionado] = useState(null);
  const [produtoExpandido, setProdutoExpandido] = useState(null);
  const produtoExpandidoRef = useRef(null);
  const [perguntas, setPerguntas] = useState([]);
  const [filtroPerguntas, setFiltroPerguntas] = useState("pendentes");
  const [rascunhosResposta, setRascunhosResposta] = useState({});
  const [carregandoPerguntas, setCarregandoPerguntas] = useState(false);
  const [perguntaEmProcessamento, setPerguntaEmProcessamento] = useState(null);
  const [erroPerguntas, setErroPerguntas] = useState("");
  const [mensagemPerguntas, setMensagemPerguntas] = useState("");
  const [requerLoginAdmin, setRequerLoginAdmin] = useState(false);

  const [imagem, setImagem] = useState(null);
  const [preview, setPreview] = useState(null);
  const [fotos, setFotos] = useState([]);

  const [mensagem, setMensagem] = useState("");
  const [loading, setLoading] = useState(false);

  const [formData, setFormData] = useState({
    nome: "",
    categoria: "COZINHA",
    estoque: "",
    descricao: "",
    preco: "",
    promocao: "",
    idAdministrador: 1
  });

  const categorias = [
    { label: "Móveis", value: "" },
    { label: "Peças", value: "PECAS" },
    { label: "Decoração", value: "RUSTICO" },
    { label: "Cozinha", value: "COZINHA" },
    { label: "Quarto", value: "QUARTO" },
    { label: "Sala", value: "SALA" }
  ];

  useEffect(() => {
    carregarProdutos();
  }, []);

  useEffect(() => {
    const token = localStorage.getItem("token");
    const administrador = localStorage.getItem("administrador");

    if (!token || !administrador) {
      navigate("/login");
    }
  }, [navigate]);

  useEffect(() => {
    if (produtoExpandido) {
      produtoExpandidoRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    }
  }, [produtoExpandido]);

  async function carregarProdutos() {
    try {
      const response = await api.get("/produtos");
      setProdutos(response.data);
    } catch (error) {
      console.error("Erro ao carregar produtos:", error);
    }
  }

  function selecionarCategoria(valor) {
    setCategoriaFiltro(valor);
    if (modo === "perguntas") {
      mudarModo("catalogo");
    }
  }

  function mudarModo(novoModo) {
    setModo(novoModo);
    setProdutoSelecionado(null);
    setProdutoExpandido(null);
    setMensagem("");
    limparFormulario();
  }

  async function carregarPerguntas(status = filtroPerguntas) {
    const token = localStorage.getItem("token");
    setCarregandoPerguntas(true);
    setErroPerguntas("");
    setRequerLoginAdmin(false);
    try {
      const { data } = await api.get(`/admin/perguntas?status=${status}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setPerguntas(data);
    } catch (error) {
      console.error("Erro ao carregar perguntas dos produtos:", error);
      registrarErroPerguntas(error, "Não foi possível carregar as perguntas.");
    } finally {
      setCarregandoPerguntas(false);
    }
  }

  function registrarErroPerguntas(error, mensagemPadrao) {
    const status = error.response?.status;
    const requerLogin = status === 401 || status === 403;
    setRequerLoginAdmin(requerLogin);
    setErroPerguntas(
      requerLogin
        ? "Sua sessão não foi reconhecida como administrador. Entre novamente com a conta administrativa."
        : error.response?.data?.error || mensagemPadrao
    );
  }

  function abrirPerguntas() {
    mudarModo("perguntas");
    setFiltroPerguntas("pendentes");
    carregarPerguntas("pendentes");
  }

  async function responderPergunta(event, perguntaId) {
    event.preventDefault();
    const resposta = rascunhosResposta[perguntaId]?.trim();
    if (!resposta) return;

    const token = localStorage.getItem("token");
    setPerguntaEmProcessamento(perguntaId);
    setErroPerguntas("");
    setMensagemPerguntas("");
    setRequerLoginAdmin(false);
    try {
      const { data } = await api.patch(
        `/admin/perguntas/${perguntaId}/resposta`,
        { resposta },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setMensagemPerguntas(
        data.notificacaoEnviada
          ? "Resposta salva e notificação enviada ao cliente."
          : "Resposta salva, mas o e-mail não foi enviado. Verifique o SMTP e tente novamente."
      );
      setRascunhosResposta((atuais) => ({ ...atuais, [perguntaId]: "" }));
      await carregarPerguntas(filtroPerguntas);
    } catch (error) {
      console.error("Erro ao responder pergunta:", error);
      registrarErroPerguntas(error, "Não foi possível salvar a resposta.");
    } finally {
      setPerguntaEmProcessamento(null);
    }
  }

  async function reenviarNotificacao(perguntaId) {
    const token = localStorage.getItem("token");
    setPerguntaEmProcessamento(perguntaId);
    setErroPerguntas("");
    setMensagemPerguntas("");
    setRequerLoginAdmin(false);
    try {
      const { data } = await api.post(
        `/admin/perguntas/${perguntaId}/notificar`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setMensagemPerguntas(
        data.notificacaoEnviada
          ? "Notificação enviada ao cliente."
          : "Não foi possível enviar o e-mail. Verifique as configurações SMTP."
      );
      await carregarPerguntas(filtroPerguntas);
    } catch (error) {
      console.error("Erro ao reenviar notificação:", error);
      registrarErroPerguntas(error, "Não foi possível reenviar a notificação.");
    } finally {
      setPerguntaEmProcessamento(null);
    }
  }

  function handleInputChange(e) {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value
    }));
  }

  function handleImageChange(e) {
    const file = e.target.files[0];

    if (file) {
      setImagem(file);

      const reader = new FileReader();
      reader.onloadend = () => {
        setPreview(reader.result);
      };

      reader.readAsDataURL(file);
    }
  }

  function limparFormulario() {
    setFormData({
      nome: "",
      categoria: "COZINHA",
      estoque: "",
      descricao: "",
      preco: "",
      promocao: "",
      idAdministrador: 1
    });

    setImagem(null);
    setPreview(null);
    limparFotos();
  }

  function adicionarFotos(e) {
    const arquivos = Array.from(e.target.files || []);
    e.target.value = "";

    if (arquivos.length === 0) return;

    const vagas = MAX_FOTOS - fotos.length;
    const aceitos = arquivos
      .filter((arquivo) => arquivo.type.startsWith("image/"))
      .slice(0, vagas);

    if (arquivos.length > vagas) {
      setMensagem(`Limite de ${MAX_FOTOS} fotos por produto.`);
    }

    setFotos((atuais) => [
      ...atuais,
      ...aceitos.map((file) => ({
        id: `${file.name}-${file.size}-${file.lastModified}-${Math.random()}`,
        file,
        preview: URL.createObjectURL(file)
      }))
    ]);
  }

  function removerFoto(id) {
    setFotos((atuais) => {
      const removida = atuais.find((item) => item.id === id);
      if (removida) URL.revokeObjectURL(removida.preview);
      return atuais.filter((item) => item.id !== id);
    });
  }

  function tornarPrincipal(id) {
    setFotos((atuais) => {
      const escolhida = atuais.find((item) => item.id === id);
      if (!escolhida) return atuais;
      return [escolhida, ...atuais.filter((item) => item.id !== id)];
    });
  }

  function limparFotos() {
    setFotos((atuais) => {
      atuais.forEach((item) => URL.revokeObjectURL(item.preview));
      return [];
    });
  }

  function preencherFormulario(produto) {
    setProdutoSelecionado(produto);
    setProdutoExpandido(null);

    setFormData({
      nome: produto.nome || "",
      categoria: produto.categoria || "COZINHA",
      estoque: produto.estoque || "",
      descricao: produto.descricao || "",
      preco: produto.preco || "",
      promocao: produto.promocao || "",
      idAdministrador: produto.administradorId || 1
    });

    setPreview(produto.foto ? imagemProdutoUrl(produto.foto) : null);
  }

  function expandirProduto(produto) {
    setProdutoExpandido(produto);
    setProdutoSelecionado(null);
  }

  async function criarProduto(e) {
    e.preventDefault();

    if (
      !formData.nome ||
      !formData.categoria ||
      !formData.estoque ||
      !formData.descricao ||
      !formData.preco ||
      fotos.length === 0
    ) {
      setMensagem(
        "Preencha todos os campos obrigatórios, inclusive a descrição, e selecione uma imagem."
      );
      return;
    }

    try {
      setLoading(true);

      const token = localStorage.getItem("token");

      const data = new FormData();
      data.append("nome", formData.nome);
      data.append("categoria", formData.categoria);
      data.append("estoque", formData.estoque);
      data.append("descricao", formData.descricao);
      data.append("preco", formData.preco);
      data.append("idAdministrador", formData.idAdministrador);

      fotos.forEach((item, indice) => {
        data.append(
          indice === 0 ? CAMPO_FOTO_PRINCIPAL : CAMPO_FOTOS_EXTRAS,
          item.file
        );
      });

      await api.post("/produtos", data, {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "multipart/form-data"
        }
      });

      setMensagem("Produto publicado com sucesso!");
      limparFormulario();
      carregarProdutos();
      setModo("catalogo");
    } catch (error) {
      console.error(error);
      setMensagem(error.response?.data?.error || "Erro ao publicar produto.");
    } finally {
      setLoading(false);
    }
  }

  async function atualizarProduto(e) {
    e.preventDefault();

    if (!produtoSelecionado) {
      setMensagem("Selecione um produto para atualizar.");
      return;
    }

    try {
      setLoading(true);

      const token = localStorage.getItem("token");

      let foto = produtoSelecionado.foto;

      if (imagem) {
        const uploadData = new FormData();
        uploadData.append("foto", imagem);

        const uploadResponse = await api.post("/upload", uploadData, {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "multipart/form-data"
          }
        });

        foto = uploadResponse.data.url;
      }

      await api.put(
        `/produtos/id/${produtoSelecionado.id}`,
        {
          nome: formData.nome,
          categoria: formData.categoria,
          estoque: Number(formData.estoque),
          descricao: formData.descricao,
          preco: Number(formData.preco),
          foto
        },
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      setMensagem("Produto atualizado com sucesso!");
      limparFormulario();
      setProdutoSelecionado(null);
      carregarProdutos();
    } catch (error) {
      console.error(error);
      setMensagem(error.response?.data?.error || "Erro ao atualizar produto.");
    } finally {
      setLoading(false);
    }
  }

  async function deletarProduto() {
    if (!produtoSelecionado) return;

    try {
      setLoading(true);

      const token = localStorage.getItem("token");

      await api.delete(`/produtos/id/${produtoSelecionado.id}`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      setMensagem("Produto deletado com sucesso!");
      setProdutoSelecionado(null);
      carregarProdutos();
    } catch (error) {
      console.error(error);
      setMensagem(error.response?.data?.error || "Erro ao deletar produto.");
    } finally {
      setLoading(false);
    }
  }

  function sair() {
    localStorage.removeItem("token");
    localStorage.removeItem("usuario");
    localStorage.removeItem("administrador");
    navigate("/login");
  }

  const produtosFiltrados = produtos.filter((produto) => {
    const buscaNormalizada = busca.toLowerCase();

    const correspondeBusca =
      produto.nome?.toLowerCase().includes(buscaNormalizada) ||
      produto.categoria?.toLowerCase().includes(buscaNormalizada) ||
      String(produto.id).includes(buscaNormalizada);

    const correspondeCategoria = categoriaFiltro
      ? produto.categoria === categoriaFiltro
      : true;

    return correspondeBusca && correspondeCategoria;
  });

  return (
    <div className="admin-page">
      <aside className="admin-sidebar">
        <div className="admin-search">
          <span>🔍</span>
          <input
            type="text"
            placeholder="cod PTD: 0001"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </div>

        <div className="admin-categories">
          {categorias.map((categoria) => (
            <button
              key={categoria.label}
              onClick={() => selecionarCategoria(categoria.value)}
              className={categoriaFiltro === categoria.value ? "active" : ""}
            >
              {categoria.label}
            </button>
          ))}
          <button
            type="button"
            className={modo === "perguntas" ? "active" : ""}
            onClick={abrirPerguntas}
          >
            Perguntas sobre produtos
          </button>
        </div>

        <button className="admin-exit" onClick={sair}>
          ↪ Sair
        </button>
      </aside>

      <main className="admin-content">
        {modo !== "perguntas" && <div className="admin-actions">
          <button
            className={`action-btn add ${modo === "adicionar" ? "selected" : ""}`}
            onClick={() => mudarModo("adicionar")}
          >
            Adicionar novo produto
          </button>

          <button
            className={`action-btn update ${modo === "atualizar" ? "selected" : ""}`}
            onClick={() => mudarModo("atualizar")}
          >
            Atualizar produto
          </button>

          <button
            className={`action-btn delete ${modo === "deletar" ? "selected" : ""}`}
            onClick={() => mudarModo("deletar")}
          >
            Deletar produto
          </button>
        </div>}

        {mensagem && <div className="admin-message">{mensagem}</div>}

        {modo === "perguntas" && (
          <section className="admin-questions">
            <header className="admin-questions-header">
              <div>
                <h1>Perguntas sobre produtos</h1>
                <p>Responda às dúvidas dos clientes e acompanhe as notificações por e-mail.</p>
              </div>
              <div className="admin-questions-header-actions">
                <button type="button" onClick={() => mudarModo("catalogo")}>
                  Voltar ao catálogo
                </button>
                <button
                  type="button"
                  onClick={() => carregarPerguntas(filtroPerguntas)}
                  disabled={carregandoPerguntas}
                >
                  Atualizar
                </button>
              </div>
            </header>

            <div className="admin-question-filters" role="group" aria-label="Filtrar perguntas">
              <button
                type="button"
                className={filtroPerguntas === "pendentes" ? "active" : ""}
                aria-pressed={filtroPerguntas === "pendentes"}
                onClick={() => {
                  setFiltroPerguntas("pendentes");
                  carregarPerguntas("pendentes");
                }}
              >
                Aguardando resposta
              </button>
              <button
                type="button"
                className={filtroPerguntas === "respondidas" ? "active" : ""}
                aria-pressed={filtroPerguntas === "respondidas"}
                onClick={() => {
                  setFiltroPerguntas("respondidas");
                  carregarPerguntas("respondidas");
                }}
              >
                Respondidas
              </button>
            </div>

            {mensagemPerguntas && (
              <p className="admin-questions-success" role="status">{mensagemPerguntas}</p>
            )}
            {erroPerguntas && (
              <div className="admin-questions-error-block">
                <p className="admin-questions-error" role="alert">{erroPerguntas}</p>
                {requerLoginAdmin && (
                  <button type="button" onClick={sair}>
                    Entrar novamente
                  </button>
                )}
              </div>
            )}
            {carregandoPerguntas ? (
              <p className="admin-questions-empty">Carregando perguntas...</p>
            ) : perguntas.length === 0 ? (
              <p className="admin-questions-empty">
                {filtroPerguntas === "pendentes"
                  ? "Não há perguntas aguardando resposta."
                  : "Ainda não há perguntas respondidas."}
              </p>
            ) : (
              <div className="admin-questions-list">
                {perguntas.map((item) => (
                  <article className="admin-question-card" key={item.id}>
                    <div className="admin-question-meta">
                      <strong>{item.produto.nome}</strong>
                      <button
                        type="button"
                        onClick={() => window.open(`/produto/${item.produto.id}`, "_blank", "noopener,noreferrer")}
                      >
                        Ver produto
                      </button>
                    </div>
                    <p className="admin-question-customer">
                      {item.usuario.nome} · {item.usuario.email}
                    </p>
                    <p className="admin-question-text">{item.pergunta}</p>
                    <small>
                      Enviada em {new Date(item.criadaEm).toLocaleString("pt-BR")}
                    </small>

                    {item.resposta ? (
                      <div className="admin-question-answer">
                        <strong>Resposta enviada</strong>
                        <p>{item.resposta}</p>
                        <span className={`admin-email-status ${item.statusNotificacao}`}>
                          E-mail: {item.statusNotificacao}
                        </span>
                        {item.erroNotificacao && (
                          <p className="admin-questions-error">{item.erroNotificacao}</p>
                        )}
                        {item.statusNotificacao !== "enviada" && (
                          <button
                            type="button"
                            className="admin-question-retry"
                            disabled={perguntaEmProcessamento === item.id}
                            onClick={() => reenviarNotificacao(item.id)}
                          >
                            {perguntaEmProcessamento === item.id
                              ? "Enviando..."
                              : "Reenviar notificação"}
                          </button>
                        )}
                      </div>
                    ) : (
                      <form
                        className="admin-question-form"
                        onSubmit={(event) => responderPergunta(event, item.id)}
                      >
                        <label htmlFor={`resposta-${item.id}`}>Sua resposta</label>
                        <textarea
                          id={`resposta-${item.id}`}
                          value={rascunhosResposta[item.id] || ""}
                          maxLength={2000}
                          minLength={2}
                          required
                          onChange={(event) =>
                            setRascunhosResposta((atuais) => ({
                              ...atuais,
                              [item.id]: event.target.value
                            }))
                          }
                        />
                        <button
                          type="submit"
                          disabled={perguntaEmProcessamento === item.id}
                        >
                          {perguntaEmProcessamento === item.id
                            ? "Salvando..."
                            : "Enviar resposta"}
                        </button>
                      </form>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {modo === "adicionar" && (
          <form className="admin-form-box" onSubmit={criarProduto}>
            <MultiImageBox
              title="Adicionar fotos:"
              fotos={fotos}
              max={MAX_FOTOS}
              onAdd={adicionarFotos}
              onRemove={removerFoto}
              onMakeMain={tornarPrincipal}
            />

            <div className="admin-form-fields">
              <input
                name="nome"
                value={formData.nome}
                onChange={handleInputChange}
                placeholder="Nome do produto:"
              />

              <select
                name="categoria"
                value={formData.categoria}
                onChange={handleInputChange}
              >
                <option value="COZINHA">Cozinha</option>
                <option value="SALA">Sala</option>
                <option value="QUARTO">Quarto</option>
                <option value="MESAS">Mesas</option>
                <option value="GUARDA_ROUPAS">Guarda roupas</option>
                <option value="PECAS">Peças</option>
                <option value="RUSTICO">Rústico</option>
              </select>

              <input
                name="estoque"
                type="number"
                value={formData.estoque}
                onChange={handleInputChange}
                placeholder="Inserir quantidade em estoque:"
              />

              <input
                name="preco"
                type="number"
                value={formData.preco}
                onChange={handleInputChange}
                placeholder="Inserir o valor do produto:"
              />

              <input
                name="promocao"
                value={formData.promocao}
                onChange={handleInputChange}
                placeholder="Adicionar promoção:"
              />
            </div>

            <div className="admin-description">
              <label>Descrição do produto:</label>
              <textarea
                name="descricao"
                value={formData.descricao}
                onChange={handleInputChange}
              />

              <div className="admin-form-buttons">
                <button type="button" className="cancel" onClick={() => mudarModo("catalogo")}>
                  Cancelar
                </button>

                <button type="submit" className="publish" disabled={loading}>
                  {loading ? "Publicando..." : "Publicar"}
                </button>
              </div>
            </div>
          </form>
        )}

        {(modo === "atualizar" || modo === "deletar") && (
          <>
            <div className="admin-search-line">
              <input
                type="text"
                placeholder={
                  modo === "atualizar"
                    ? "Buscar produto para atualização"
                    : "Buscar produto para deleção"
                }
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
            </div>

            <div className="admin-carousel-wrapper">
              <div className="admin-carousel">
                {produtosFiltrados.map((produto) => (
                  <div className="admin-mini-card" key={produto.id}>
                    <img
                      src={imagemProdutoUrl(produto.foto)}
                      alt={produto.nome}
                    />

                    <div className="mini-info">
                      <span></span>
                      <span></span>
                      <span></span>
                      <span></span>

                      <button
                        className={modo === "atualizar" ? "mini-update" : "mini-delete"}
                        onClick={() => preencherFormulario(produto)}
                      >
                        {modo === "atualizar" ? "Atualizar" : "Deletar"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {modo === "atualizar" && produtoSelecionado && (
          <>
            <div className="selected-product-box">
              <img
                src={imagemProdutoUrl(produtoSelecionado.foto)}
                alt={produtoSelecionado.nome}
              />

              <div className="selected-info">
                <p>Nome: {produtoSelecionado.nome}</p>
                <p>Categoria: {produtoSelecionado.categoria}</p>
                <p>Estoque: {produtoSelecionado.estoque}</p>
                <p>Valor: R$ {Number(produtoSelecionado.preco).toFixed(2)}</p>
                <p>Promoção: Nenhuma</p>
              </div>

              <div className="selected-description">
                <p>Descrição:</p>
                <span>{produtoSelecionado.descricao}</span>
              </div>
            </div>

            <form className="admin-form-box" onSubmit={atualizarProduto}>
              <ImageBox
                title="Atualizar fotos"
                preview={preview}
                onChange={handleImageChange}
              />

              <div className="admin-form-fields">
                <input name="nome" value={formData.nome} onChange={handleInputChange} />

                <select
                  name="categoria"
                  value={formData.categoria}
                  onChange={handleInputChange}
                >
                  <option value="COZINHA">Cozinha</option>
                  <option value="SALA">Sala</option>
                  <option value="QUARTO">Quarto</option>
                  <option value="MESAS">Mesas</option>
                  <option value="GUARDA_ROUPAS">Guarda roupas</option>
                  <option value="PECAS">Peças</option>
                  <option value="RUSTICO">Rústico</option>
                </select>

                <input
                  name="estoque"
                  type="number"
                  value={formData.estoque}
                  onChange={handleInputChange}
                />

                <input
                  name="preco"
                  type="number"
                  value={formData.preco}
                  onChange={handleInputChange}
                />

                <input
                  name="promocao"
                  value={formData.promocao}
                  onChange={handleInputChange}
                />
              </div>

              <div className="admin-description">
                <label>Editar Descrição do produto:</label>

                <textarea
                  name="descricao"
                  value={formData.descricao}
                  onChange={handleInputChange}
                />

                <div className="admin-form-buttons">
                  <button
                    type="button"
                    className="cancel"
                    onClick={() => mudarModo("catalogo")}
                  >
                    Cancelar
                  </button>

                  <button type="submit" className="publish" disabled={loading}>
                    {loading ? "Atualizando..." : "Atualizar"}
                  </button>
                </div>
              </div>
            </form>
          </>
        )}

        {modo === "deletar" && produtoSelecionado && (
          <div className="delete-confirm-box">
            <img
              src={imagemProdutoUrl(produtoSelecionado.foto)}
              alt={produtoSelecionado.nome}
            />

            <div className="delete-info">
              <h3>Tem certeza que deseja excluir este produto do catálogo?</h3>
              <p>Nome: {produtoSelecionado.nome}</p>
              <p>Categoria: {produtoSelecionado.categoria}</p>
              <p>Descrição: {produtoSelecionado.descricao}</p>
              <p>Estoque: {produtoSelecionado.estoque}</p>
              <p>Preço: R$ {Number(produtoSelecionado.preco).toFixed(2)}</p>

              <div>
                <button
                  className="cancel-small"
                  onClick={() => mudarModo("catalogo")}
                >
                  Cancelar
                </button>

                <button
                  className="delete-small"
                  onClick={deletarProduto}
                  disabled={loading}
                >
                  {loading ? "Deletando..." : "Deletar"}
                </button>
              </div>
            </div>
          </div>
        )}

        {produtoExpandido && (
          <div className="expanded-product-box" ref={produtoExpandidoRef}>
            <div className="expanded-image">
              <CarrosselProduto
                key={produtoExpandido.id}
                imagens={listarFotos(produtoExpandido)}
                alt={produtoExpandido.nome}
              />
            </div>

            <div className="expanded-info">
              <h2>{produtoExpandido.nome}</h2>

              <p>
                <strong>Categoria:</strong> {produtoExpandido.categoria}
              </p>

              <p>
                <strong>Estoque:</strong> {produtoExpandido.estoque}
              </p>

              <p>
                <strong>Preço:</strong> R$ {Number(produtoExpandido.preco).toFixed(2)}
              </p>

              <div className="expanded-description">
                {produtoExpandido.descricao || "Produto sem descrição cadastrada."}
              </div>

              <button
                className="expanded-close"
                onClick={() => setProdutoExpandido(null)}
              >
                Fechar
              </button>
            </div>
          </div>
        )}

        {modo !== "perguntas" && (
          <section className="admin-products-grid">
            {produtosFiltrados.map((produto) => (
              <div
                className="admin-product-card"
                key={produto.id}
                onClick={() => expandirProduto(produto)}
              >
                <img
                  src={imagemProdutoUrl(produto.foto)}
                  alt={produto.nome}
                />
              </div>
            ))}
          </section>
        )}
      </main>
    </div>
  );
}

function ImageBox({ title, preview, onChange }) {
  return (
    <div className="image-box">
      <label>{title}</label>

      <div className="main-image-upload">
        {preview ? (
          <img src={preview} alt="Preview" />
        ) : (
          <span>+</span>
        )}

        <input type="file" accept="image/*" onChange={onChange} />
      </div>

      <div className="small-image-row">
        <div>+</div>
        <div>+</div>
        <div>+</div>
      </div>
    </div>
  );
}

function MultiImageBox({ title, fotos, max, onAdd, onRemove, onMakeMain }) {
  const cheio = fotos.length >= max;

  return (
    <div className="image-box">
      <label>
        {title} ({fotos.length}/{max})
      </label>

      <div className="main-image-upload">
        {fotos[0] ? (
          <img src={fotos[0].preview} alt="Foto principal" />
        ) : (
          <span>+</span>
        )}

        <input
          type="file"
          accept="image/*"
          multiple
          disabled={cheio}
          onChange={onAdd}
        />
      </div>

      <div className="multi-thumbs">
        {fotos.map((item, indice) => (
          <div
            className={`multi-thumb ${indice === 0 ? "principal" : ""}`}
            key={item.id}
          >
            <img src={item.preview} alt={`Foto ${indice + 1}`} />

            {indice === 0 ? (
              <span className="multi-thumb-selo">Principal</span>
            ) : (
              <button
                type="button"
                className="multi-thumb-principal"
                title="Tornar foto principal"
                onClick={() => onMakeMain(item.id)}
              >
                Tornar
              </button>
            )}

            <button
              type="button"
              className="multi-thumb-remover"
              aria-label={`Remover foto ${indice + 1}`}
              onClick={() => onRemove(item.id)}
            >
              ×
            </button>
          </div>
        ))}

        {!cheio && (
          <label className="multi-thumb multi-thumb-add">
            +
            <input type="file" accept="image/*" multiple onChange={onAdd} />
          </label>
        )}
      </div>
    </div>
  );
}