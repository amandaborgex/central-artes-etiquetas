# Status: Central de artes e etiquetas

**Última atualização:** 2026-12-18 · fluxo sem pré-arte, ficha técnica vinda de outro sistema (simulado) e aprovação da Sauana como aviso.

## Origem e decisões da PO (2026-12-08)
- Especificação: `PROMPT.md` (Downloads da PO), seções 1 a 15.
- **Projeto novo**, separado da Biblioteca de processos (`central-processos`).
- **Protótipo direto** (sem fase de spec antes).
- **Mesma stack da Biblioteca:** Next.js 16 + TypeScript + PGlite, login e e-mail simulados.
- **IA simulada primeiro:** encaixe pronto em `src/lib/ia.ts`; o modelo com visão entra depois.
- **Setor Comercial** (2026-12-10): é quem normalmente abre as solicitações. Como setor, acompanha todas, recebe os avisos gerais e vê os documentos do produto. Pessoa de teste: comercial@teste.local.

## Feito
- Fluxo completo das 8 etapas, plano por pedido (Laboratório só com etiqueta), assumir, voltar com justificativa, ajustes, NC com retorno ao setor, histórico.
- Prazos em horas úteis, dias úteis e dias corridos; expediente 7h-17h; feriados fixos + Sexta-feira Santa; mensagens "Faltam / Vence hoje / Atrasado / Sem resposta"; lead time com e sem etiqueta; tabela editável só pelo PMO.
- Formulário com estimativa ao vivo, alerta de embarque, prioridade alta sugerida para exportação, produto existente traz a ficha.
- Painel (visão geral, fila do setor, minhas solicitações), faróis clicáveis, busca, avisos dispensáveis por pessoa, tabela "Onde estão as solicitações".
- Ficha técnica no formato Ybera, versionada, com diferenças (valor antigo riscado), só Marketing edita; PDF com anexos (pdf-lib, até 12 páginas por PDF).
- Galeria por produto: versões ativa/substituída/inativa por tipo e conjunto de países, filtros com contagem, agrupamento por país, cartões com capa (PDF renderizado), lista com último revisor, carregar arte antiga (PMO), tela do produto, PNG, "Alteração da arte" com inativação, avisos (incl. PCP) e janela de e-mail.
- Indicadores AS, NNC, TEF, revisões, tabela por etapa, descumprimentos de exportação com CAPA.
- Equipe (PMO). Tempo real por consulta a cada 4 s.
- **Evidências:** 12 testes (calendário e roteiro 1-9 pelo serviço); roteiro 1-10 rodado no servidor real; telas conferidas no navegador; `next build` ok.

## Prioridade pela data desejada (pedido da PO, 2026-12-10)
- A nova solicitação tem o campo obrigatório **"Data limite para todo o processo"** (texto revisto pela PO em 2026-12-10). Quem pede **não escolhe a prioridade**.
- Regra (servidor, `prioridadePorData` em `src/lib/prazos.ts`): é a prioridade **mais baixa** cuja previsão (soma dos prazos do plano, sem ajustes) termina até a data. Se nem a alta termina, abre como alta e o histórico registra o risco.
- Exportação: se o embarque vem antes da data desejada, o embarque é o limite.
- Data antes do lead time da prioridade alta: aviso em vermelho "Data fora do lead time" nos dois formulários, com a data mínima possível. É aviso, não bloqueio: a solicitação pode ser enviada.
- Data no passado é recusada. A prioridade enviada pela tela é ignorada (teste cobre).
- "Alteração da arte" segue a mesma regra (decisão da PO, 2026-12-10): pede a data desejada, sem escolha de prioridade.

## Alteração da arte (pedidos da PO, 2026-12-10)
- **Começa direto na Criação das peças** (Marketing): plano `criacao → sauana → reg_final → suprimentos (→ laboratorio se houver etiqueta)`. Pré-arte e Reg. pré-arte ficam fora; a ficha técnica atual do produto já entra como v1 do pedido (`montarPlano(pecas, true)`).
- **E-mail aos envolvidos enviado pelo sistema**, sem clique, quando o Regulatório ou o PMO pede a alteração (inativa as versões).
  - Com SMTP configurado (`.env.local`, ver README) sai de verdade; sem ele, fica em **modo de teste**: registra e não sai.
  - Todo envio fica registrado (coleção `email`), e o PMO vê a lista em Equipe → "E-mails enviados pelo sistema".
  - Se o servidor de e-mail recusar, a janela mostra a falha e mantém os botões "Abrir no meu e-mail" e "Copiar".
  - Biblioteca: nodemailer 10.6.6 (a 7 tinha falhas conhecidas), sem acesso a arquivo nem URL.

## Indicadores de atraso por setor (pedido da PO, 2026-12-10)
Na aba Indicadores, acima das tabelas que já existiam:
- **Atraso por setor** (Marketing, Regulatório, Suprimentos, Laboratório):
  - passagens pelas etapas do setor e % fora do prazo;
  - tempo médio parado e atraso médio quando atrasa;
  - quantas vezes devolveu para revisão;
  - quantas solicitações estão com o setor agora e quantas estão atrasadas.
- **Solicitações em cada etapa e tempo parado**:
  - quantas estão em cada etapa agora e quantas com o prazo vencido;
  - média de tempo parado agora e a que está parada há mais tempo (com link);
  - tempo médio na etapa;
  - quantas vezes a etapa devolveu e quantas vezes a solicitação voltou para ela.
- **Voltas para revisão por solicitação**: número de voltas, ajustes, NCs e o caminho (ex.: "Aprovação da Sauana → Criação das peças").
- **Regras:**
  - O tempo conta em horas de expediente (7h-17h, dias úteis; 1 d.u. = 10 h), até a saída da etapa ou até agora (`horasUteisEntre`).
  - "Volta" é toda passagem de uma etapa para outra igual ou anterior no fluxo (ajuste, devolução ou NC), lida do registro de etapas, então vale também para o histórico antigo.
  - "Agora" ignora o filtro de período; as médias e as voltas seguem o filtro.
- Testes: `tests/indicadores.test.ts`.

## Documentos do produto: Dossiê, MSDS e CLV (pedido da PO, 2026-12-10)
- A página do produto (Galeria) tem a seção **"Documentos do produto"**, com Dossiê do produto, MSDS (ficha de segurança) e CLV (certificado de livre venda).
- **Versões:**
  - Cada anexo é uma versão (v1, v2…). O novo do mesmo tipo substitui o anterior.
  - No CLV, a substituição vale só para os mesmos países. Ele exige país, então pode haver um vigente por país ou conjunto de países.
  - Versão substituída: ver na tela, sem baixar ("só consulta"), como nas artes.
- **Validade** opcional em todos:
  - chip vermelho "Vencido em…";
  - chip amarelo "Vence em… (N dias)" até 60 dias antes;
  - sem chip depois disso.
- **Quem anexa:** só o Regulatório. **Quem vê:** só Comercial e Regulatório (decisão da PO, 2026-12-10).
  - Os outros setores e o solicitante não veem a seção nem o arquivo, nem por link direto (404). Teste "não vaza" em `tests/fluxo.test.ts`.
- **Aviso automático de validade** (decisão da PO, 2026-12-10):
  - Uma vez quando faltam até 60 dias e outra quando vence.
  - Vai como aviso na Central e por e-mail ao Regulatório e ao Comercial.
  - O servidor confere a cada 10 minutos enquanto alguém usa a Central (`src/server/validades.ts`) e na hora em que o documento é anexado.
  - A validade vale até o fim do dia informado.
- Comando `anexarDocProduto`; campo `documentos` no produto (opcional, para os produtos já gravados).

## Idiomas da etiqueta por país (pedido da PO, 2026-12-14)
- Fonte: planilha "PORTAFOLIO COMPLETO EXPORTAÇÃO" (linha "RÓTULO OU ETIQUETA - IDIOMA"). As células por produto estão vazias; só a regra por país foi trazida.
- **Carga inicial:**
  - América Latina (Argentina, Bolívia, Chile, Colômbia, Equador, México, Paraguai, Peru, Uruguai) e Espanha: espanhol.
  - França: francês. Lituânia: lituano. Polônia e Eslovênia: inglês.
  - Estados Unidos: ainda não definido (PO, 2026-12-14); fica "A confirmar" até o PMO cadastrar.
  - **Europa (versão EU)**: francês, inglês e holandês, numa etiqueta só para produtos com código EU (PO, 2026-12-14). Aparece como destino na escolha de países.
  - Eslovênia entrou na lista de países.
- **Tela "Idiomas por país"** (`src/lib/idiomas.ts`, `src/components/idiomas.tsx`):
  - Todos consultam. **Só o PMO** cadastra, edita e tira países (PO, 2026-12-14).
  - País novo cadastrado passa a aparecer na escolha de países.
  - Cada mudança fica no histórico (antes → depois, quem e quando), só inclusão.
- **Na solicitação:**
  - A nova solicitação mostra "A etiqueta precisa sair em" assim que os países são escolhidos.
  - Na abertura (e na alteração da arte), a solicitação guarda os idiomas que valiam e registra no histórico. Se o cadastro mudar depois, a tela avisa o que vale hoje.
  - País sem idioma cadastrado aparece como "sem idioma cadastrado", com orientação de confirmar com o Regulatório.
  - Na pré-arte, o campo "Idiomas da embalagem" do Comercial já começa preenchido com os idiomas do cadastro.
- **Pendência:** idioma dos EUA, quando a empresa definir (o PMO cadastra).

## Pré-arte como formulário por setor (decisão da PO, 2026-12-10)
- A pré-arte deixou de ser imagem: hoje ela é uma planilha Excel em que cada setor põe o que é de sua responsabilidade. Na Central virou um **formulário, como a ficha técnica, com uma parte por setor**. Objetivo da PO: a arte sair certa e sem vários ajustes.
- **Partes:** Comercial, Marketing, Laboratório, Regulatório e Suprimentos (`src/lib/prearte.ts`).
  - Campos e obrigatórios montados sem a planilha, todos `[a confirmar com a planilha Excel usada hoje]`.
- **Regras:**
  - Cada setor edita só a sua parte; o servidor ignora campos de outro setor. Cada vez que salva, gera uma nova versão.
  - Só dá para preencher nas etapas de pré-arte e antes de a arte chegar; depois fica travada, só para consulta.
  - O Marketing só envia ao Regulatório com **todas as partes completas** (obrigatórios preenchidos) e a ficha técnica salva.
  - Ao abrir a solicitação, todos os setores da pré-arte recebem o aviso "Pré-arte para preencher". Quando a última parte fica completa, o Marketing recebe "Pré-arte completa".
  - A **Fila do setor** no Painel inclui as solicitações em que falta a parte do setor (chip "Pré-arte: falta a sua parte" e contador "Pré-arte N/5").
  - O PDF da ficha traz as partes da pré-arte enquanto a arte não chegou.
  - Os anexos continuam opcionais como referências.
- **Pendência da PO:** mandar a planilha Excel usada hoje (pode ser em branco) para ajustar setores, campos e obrigatórios.

## Pré-arte e foto da galeria (decisões da PO, 2026-12-10)
- **Pré-arte fica inativa para baixar assim que a arte chega**, isto é, quando o Marketing anexa a primeira peça na Criação das peças.
  - Continua visível na tela ("Ver na tela").
  - O servidor recusa o download, inclusive por link direto (403), e a pré-arte inativa sai do "PDF da ficha com anexos".
  - O histórico registra "Pré-arte inativa para baixar: a arte chegou".
  - Regra em `preArteInativa` (`src/lib/acesso-arquivo.ts`): cada ficha aponta a solicitação de origem, porque a ficha é copiada para o produto ainda na pré-arte. Ficha antiga sem origem conta como "arte já existe".
- **Foto do produto na galeria:** sempre a arte na versão final mais recente que existir, mesmo em revisão. Sem peça "Arte", vale a peça final mais recente. Com filtro de peça, a mais recente daquela peça (`src/lib/capa.ts`).

## Produto escolhido da lista (pedido da PO, 2026-12-14)
- **Objetivo:** evitar que o mesmo produto seja cadastrado várias vezes. Um produto reúne arte, rótulo e etiqueta; a peça se escolhe na solicitação, não no nome.
- **Produtos da planilha:** os 136 produtos da planilha "PORTAFOLIO COMPLETO EXPORTAÇÃO" estão cadastrados, com código e linha:
  - 105 da versão Brasil e 31 com código EU;
  - os 5 marcados "novo" ou "??" na planilha ficam sem código;
  - a lista está em `src/lib/produtos-planilha.ts` e entra pela semente (`semearProdutos`), também depois de "Reiniciar teste";
  - um produto que já existe só ganha código e linha;
  - eles não aparecem na Galeria enquanto não tiverem arte.
- **Na "Nova solicitação",** o campo "Produto" é uma busca na lista, com o botão **"+ Adicionar novo produto"** ao lado:
  - **busca:** por nome, código ou linha. A lista junta os produtos cadastrados e os que já têm solicitação. Cada item mostra código, linha, peças na galeria e número de solicitações;
  - **"+ Adicionar novo produto":** troca a busca pelo campo "Nome do produto novo", com o botão "Escolher da lista" para voltar. Ao digitar, aparecem os **parecidos** já cadastrados (palavras em comum, sem acento, ignorando o volume), do mais parecido para o menos. Um clique troca para o produto da lista.
- **No servidor (`criarPedido`):**
  - recusa um nome fora da lista sem `produtoNovo`, com a mensagem "Escolha o produto na lista ou cadastre um produto novo.";
  - um nome que já existe (sem diferença de acento ou maiúsculas) usa sempre o nome cadastrado.
- **Visibilidade:** a lista (`Estado.catalogo`) vai para todos, só com nome, código, linha, peças na galeria e número de solicitações. Não abre as solicitações dos outros.
- **Código:** `src/lib/produtos.ts`, `src/lib/produtos-planilha.ts` e `src/components/produto-campo.tsx`.

## Volumetria do ERP, simulado (pedido da PO, 2026-12-14)
- **Objetivo:** no futuro, os dados do produto vêm do ERP. Por enquanto a integração é **simulada**.
- **Na "Nova solicitação",** ao escolher um produto da lista, o app consulta o ERP pelo código do produto e já preenche a **volumetria**, com a marca "ERP (simulado)".
  - Se a pessoa muda o valor, aparece "Diferente do ERP", com o botão "Usar a do ERP". A solicitação abre mesmo assim, e o histórico registra "Volumetria diferente do ERP".
  - Produtos sem código, kits sem medida e produtos novos não são preenchidos; a tela diz o motivo e pede o valor à mão.
  - O rótulo do campo passou a "Volumetria em ml ou g".
- **Como funciona a simulação:**
  - os dados saem da planilha de portfólio;
  - a medida é lida do nome: 500ML; 1L vira 1000 ml; 250G; 1KG vira 1000 g.
- **Para ligar o ERP real:** implementar a interface `Erp` (`buscarPorCodigo`) em `src/lib/erp.ts` e passá-la em `ctx.erp` (rota `/api/acao`). Telas e regras não mudam. `[a confirmar: qual ERP, forma de acesso (API ou banco) e quem libera]`
- **Código:** `src/lib/erp.ts`, `consultarErp` em `src/lib/servico.ts` e `src/components/nova.tsx`.

## Nome do setor (pedido da PO, 2026-12-15)
- O setor "Laboratório de CQ" passou a se chamar **"Laboratório"** em todo o app (setor, etapa, pré-arte e histórico). Os registros já gravados no histórico de pedidos antigos mantêm o texto da época.

## Fluxo sem pré-arte; ficha de outro sistema; Sauana como aviso (decisões da PO, 2026-12-18)
- **Pré-arte e Reg. pré-arte saíram do fluxo.** Todo pedido (novo ou alteração) começa na **Criação das peças**: Criação → Reg. arte final → Suprimentos → (Laboratório, se tiver etiqueta) → Concluído. As seções "Pré-arte como formulário" e "Pré-arte e foto da galeria" acima valem só como histórico.
- **Aprovação da Sauana faz parte da Criação das peças.** Deixou de ser etapa: ao entrar na Criação (abertura, alteração, ajuste do Regulatório, NC ou volta), o Marketing recebe o aviso "Aprovação da Sauana". O envio ao Regulatório (botão "Enviar ao Regulatório (arte final)", comando `enviarRegFinal`) não é bloqueado.
- **Ficha técnica preenchida por outro sistema** (`src/lib/fonte-ficha.ts`, interface `FonteFicha`). Por enquanto **simulada** a partir da planilha de portfólio, pelo código do produto: nome, linha e volume. A ficha entra como versão 1 do pedido, com "Preenchida pelo Sistema de fichas técnicas (simulado)", e o Marketing ainda pode editar. Sem código ou produto novo: vale a última ficha do produto ou o Marketing preenche.
- **Migração ao subir o sistema** (`migrarEtapasAntigas`): pedidos parados em Pré-arte, Reg. pré-arte ou Aprovação da Sauana vão para a Criação das peças com registro no histórico; o plano dos pedidos em andamento é refeito; os avisos "Pré-arte para preencher/completa" deixam de aparecer. O histórico antigo fica como estava (as etapas antigas aparecem com "(antiga)").
- Os anexos da ficha passaram a se chamar "anexos de referência"; a conferência por IA virou "Conferência com a ficha técnica (IA)".
- O fluxo TO BE desenhado (SVG) e o documento do fluxo ainda mostram a pré-arte e a etapa da Sauana: **precisam ser refeitos**.

## Decisões técnicas (registrar em ADR se o projeto seguir)
- Documentos JSON por coleção no PGlite (`docs(col,id,data)`), escrita em fila única. Arquivos no disco (`data/arquivos`).
- Fuso fixo UTC-3 (Brasil sem horário de verão). "N dias corridos" vence às 17h do N-ésimo dia.
- NC volta para: Marketing → Criação das peças; Regulatório → Reg. arte final; Suprimentos → Suprimentos.
- PMO não age nas etapas (só vê, prazos, equipe, arte antiga, alteração com inativação, CAPA).
- Download bloqueado também para versões substituídas ("só para consulta").
- Comparação de versões usa a anterior do pedido; se não houver, a vigente da galeria do mesmo tipo (preferindo o mesmo conjunto de países).

## A confirmar com a PO
- ERP: qual sistema, forma de acesso e quem libera, para trocar o ERP simulado pelo real.
- Ficha técnica: qual sistema fornece a ficha, forma de acesso e quais campos vêm dele `[a confirmar: qual sistema]`.
- Data de corte do prazo em dias corridos (17h, como nos dias úteis?).
- Se solicitantes podem pedir "Alteração da arte" (hoje: qualquer pessoa; só Regulatório/PMO inativam).
- Login corporativo, banco definitivo, conta de e-mail que envia (SMTP do Outlook/Office 365 da Ybera, a pedir à TI) e chave do modelo de IA.

## Próximos passos
1. PO avaliar o protótipo com o roteiro da seção 15.
2. Ligar o modelo com visão (PDF → imagens das páginas 1-3) atrás de `Comparador`.
3. Login corporativo e hospedagem.

## Retomada rápida
`npm run dev` (porta 3200), entrar como `pmo@teste.local`, "Reiniciar teste" para limpar.
