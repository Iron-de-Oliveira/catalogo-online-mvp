🧭 PASSO A PASSO
1️⃣ Clonar o projeto
git clone https://github.com/Iron-de-Oliveira/catalogo-online-mvp.git
cd catalogo-online-mvp
2️⃣ Ir para a branch do backend
git checkout backend

Atualizar a branch:

git pull origin backend
3️⃣ Criar sua própria branch

Sempre criar uma branch no padrão:

git checkout -b feature/nome-da-feature
🔹 Exemplos:
git checkout -b feature/login-backend
git checkout -b feature/api-produtos
git checkout -b feature/crud-produtos
4️⃣ Configurar o ambiente backend
cd BACKEND
nvm use

Se não tiver a versão:

nvm install
nvm use

Instalar dependências:

npm install

Configurar variáveis de ambiente:

cp .env.example .env

Rodar Prisma:

npx prisma generate
npx prisma migrate dev

Rodar servidor:

npm run dev
5️⃣ Desenvolver normalmente

Faça suas alterações no backend.

6️⃣ Antes de subir (muito importante)

Atualizar com a branch backend:

git checkout backend
git pull origin backend

git checkout feature/nome-da-feature
git merge backend
7️⃣ Subir sua branch
git add .
git commit -m "feat: descrição da sua alteração"
git push origin feature/nome-da-feature
8️⃣ Integrar com o backend

Após finalizar:

git checkout backend
git pull origin backend

git merge feature/nome-da-feature
git push origin backend
⚠️ REGRAS IMPORTANTES

❌ NÃO FAZER:

git push direto na backend

❌ NÃO trabalhar na main

✅ SEMPRE FAZER:

Criar branch feature/*
Atualizar antes de subir
Testar antes de fazer merge


///////////////////////////////////////
//////⚙️ Instalação do Backend////////
//////////////////////////////////////

📌 1. Acessar a pasta do backend
cd BACKEND

📌 2. Usar a versão correta do Node
nvm use

Se não tiver a versão instalada:

nvm install
nvm use

📌 3. Instalar dependências
npm install

📌 4. Configurar variáveis de ambiente

Criar o arquivo .env:

cp .env.example .env

📌 5. Configurar Prisma
Gerar o Prisma Client:

npx prisma generate

Rodar as migrations:

npx prisma migrate dev

📌 6. Rodar o backend
npm run dev

💡 Observações
O npm install instala todas as dependências do package.json
Sempre rodar os comandos dentro da pasta BACKEND
O banco de dados deve estar rodando (PostgreSQL ou Docker)
Não versionar .env

## Várias fotos por produto

As rotas `POST /produtos` e `PUT /produtos/id/:id` aceitam imagens em
`multipart/form-data`. Envie até 10 arquivos repetindo o campo `fotos`.
O campo legado `foto` continua aceito para manter compatibilidade: na criação
ele também pode ser usado como a única imagem; na atualização, substitui a foto
principal. Enviar `fotos` durante a atualização adiciona imagens à galeria.

As respostas mantêm `foto` como URL da imagem principal e incluem `fotos`,
uma lista ordenada de objetos com `id`, `url`, `ordem` e `produtoId`. A migration
`20261112230000_add_multiple_product_images` cria a tabela de imagens e copia
para ela a foto principal dos produtos já cadastrados.

## Lista de desejos

Clientes autenticados podem consultar `GET /lista-desejos`, adicionar produtos
com `POST /lista-desejos/:produtoId` e removê-los com
`DELETE /lista-desejos/:produtoId`. A lista é individual por conta. A migration
`20261126220000_add_product_favorites` cria a tabela de favoritos; aplique-a
com `npx prisma migrate dev` durante o desenvolvimento ou
`npx prisma migrate deploy` no ambiente de produção.
Uma migration seguinte habilita Row Level Security na tabela, sem criar policies
públicas; as operações continuam restritas às rotas autenticadas do backend.

## Perguntas sobre produtos

Clientes autenticados podem consultar `GET /perguntas/produto/:produtoId` e
enviar perguntas em `POST /perguntas/produto/:produtoId`. Administradores
autenticados gerenciam a fila em `GET /admin/perguntas?status=pendentes` (ou
`respondidas`), respondem em `PATCH /admin/perguntas/:id/resposta` e podem
repetir uma notificação com `POST /admin/perguntas/:id/notificar`.

A migration `20261128180000_add_product_questions` cria as perguntas e habilita
RLS sem policies públicas. As operações de leitura e gravação passam pelo
backend Express, com autenticação obrigatória para enviar perguntas e responder.

Configure no ambiente do backend `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`,
`SMTP_PASSWORD` e `SMTP_FROM`, além de `FRONTEND_URL` para links aos produtos.
Use credenciais de SMTP guardadas como secrets no host; não as coloque no
frontend nem no repositório. Se o envio falhar, a resposta permanece salva e a
fila administrativa permite tentar enviar a notificação novamente.