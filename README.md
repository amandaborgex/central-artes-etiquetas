# Central de artes e etiquetas (Ybera)

Sistema web interno do processo **MKT-FLX-001-01**: criação e alteração de artes, rótulos, etiquetas e serigrafias, da pré-arte até a peça aprovada e impressa, com prazos do **SLA-GQ-001**.

Protótipo funcional. Ver `docs/status.md` para o que está pronto, as decisões e o que falta.

## Rodar

Node 22+ (nesta máquina: `%LOCALAPPDATA%\Programs\nodejs`, fora do PATH).

```powershell
& "$env:LOCALAPPDATA\Programs\nodejs\npm.cmd" install
```

Como o Node não está no PATH, o `npm run dev` falha ("node não é reconhecido"). Use o Node pelo caminho completo:

```powershell
$env:CA_DATA_DIR = "$env:USERPROFILE\Projetos Claude\central-artes\data"; & "$env:LOCALAPPDATA\Programs\nodejs\node.exe" "$env:USERPROFILE\Projetos Claude\central-artes\node_modules\next\dist\bin\next" dev "$env:USERPROFILE\Projetos Claude\central-artes" --port 3200
```

Abra http://localhost:3200 e escolha uma pessoa de teste (uma por setor). Os dados ficam em `data/` (fora do git). O PMO tem o botão **Reiniciar teste**.

```powershell
& "$env:LOCALAPPDATA\Programs\nodejs\npm.cmd" test
```

## Estrutura

- `src/lib/`: regras puras e testadas (calendário de dias úteis, prazos e lead time, ficha técnica, fluxo e permissões em `servico.ts`, indicadores, IA).
- `src/server/`: banco (PGlite), sessão simulada, PDF da ficha.
- `src/app/api/`: rotas; toda ação passa por `/api/acao` e é validada no servidor.
- `src/components/`: telas (Painel, Nova solicitação, Detalhe, Ficha, Galeria, Prazos, Indicadores, Equipe).
- `tests/`: calendário e roteiro de aceite da seção 15 do PROMPT.
