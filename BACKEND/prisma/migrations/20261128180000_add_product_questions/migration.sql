CREATE TABLE "perguntas_produtos" (
    "id_pergunta" SERIAL NOT NULL,
    "id_produto" INTEGER NOT NULL,
    "id_usuario" TEXT NOT NULL,
    "pergunta" VARCHAR(1000) NOT NULL,
    "resposta" VARCHAR(2000),
    "criada_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondida_em" TIMESTAMP(3),
    "respondida_por_id" INTEGER,
    "status_notificacao" VARCHAR(20) NOT NULL DEFAULT 'pendente',
    "erro_notificacao" VARCHAR(500),

    CONSTRAINT "perguntas_produtos_pkey" PRIMARY KEY ("id_pergunta")
);

CREATE INDEX "perguntas_produtos_id_produto_criada_em_idx"
ON "perguntas_produtos"("id_produto", "criada_em");

CREATE INDEX "perguntas_produtos_respondida_em_idx"
ON "perguntas_produtos"("respondida_em");

ALTER TABLE "perguntas_produtos"
ADD CONSTRAINT "perguntas_produtos_id_produto_fkey"
FOREIGN KEY ("id_produto") REFERENCES "produtos"("id_produto")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "perguntas_produtos"
ADD CONSTRAINT "perguntas_produtos_id_usuario_fkey"
FOREIGN KEY ("id_usuario") REFERENCES "Usuario"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "perguntas_produtos"
ADD CONSTRAINT "perguntas_produtos_respondida_por_id_fkey"
FOREIGN KEY ("respondida_por_id") REFERENCES "administradores"("id_administrador")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "perguntas_produtos" ENABLE ROW LEVEL SECURITY;
