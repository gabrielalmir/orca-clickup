# ClickUp para Orca

Tarefas do ClickUp na sidebar direita do Orca Desktop. A aba permite consultar listas e sprints, atualizar status e vincular tarefas a worktrees e sessões de agentes CLI.

## Instalação

Use o Orca Desktop **1.4.280 ou superior**, com acesso ao cofre do sistema operacional. No Linux, inicie e desbloqueie um serviço de credenciais compatível antes de abrir o aplicativo.

### Direto pelo GitHub

Com o Orca Desktop aberto, execute na máquina que roda o aplicativo. No Linux, substitua `orca` por `orca-ide`. Se o Orca Desktop roda no Windows e o workspace está no WSL, execute no terminal do Windows.

```sh
orca plugin install gabrielalmir/orca-clickup@v0.1.0
```

Revise a origem e as permissões exibidas pelo Orca. Se a CLI retornar `approval_required`, execute o comando de aprovação que ela indicar. O perfil `trusted-worker` executa código Node no host do Orca com as permissões da sua conta.

Em um workspace aberto, selecione **ClickUp** na sidebar direita ou execute `orca plugin open gabrielalmir.clickup --panel clickup`. [Release v0.1.0 no GitHub](https://github.com/gabrielalmir/orca-clickup/releases/tag/v0.1.0)

### Pela pasta local

Baixe ou clone o projeto. Em **Settings → Plugins → Development folders…**, adicione a pasta que contém `orca-plugin.json`, revise as permissões e habilite **ClickUp**. O Orca carrega os arquivos TypeScript diretamente.

Pelo terminal, `orca plugin dev load .` abre a revisão para a pasta local. Depois da aprovação, use `orca plugin open local.clickup --panel clickup`. Para remover a pasta, use **Development folders…** ou `orca plugin dev unload .`.

### Conectar ao ClickUp

Gere um token pessoal no ClickUp em **Settings → Apps → API Token**. No painel do Orca, preencha **Nome do perfil**, cole o token e selecione **Adicionar perfil**.

[Instalação de plugins do Orca](https://github.com/stablyai/orca/blob/main/docs/reference/plugin-authoring.md) · [Token pessoal do ClickUp](https://developer.clickup.com/docs/authentication)

## Perfis ClickUp

Use **Adicionar perfil** para cadastrar outro token pessoal e dê um nome que identifique a conta. O seletor **Perfil ClickUp** troca os Workspaces e as tarefas para a conta escolhida. O painel restaura a última seleção ao reabrir. Se já havia um token salvo, ele aparece automaticamente no perfil **ClickUp**.

Abra **Gerenciar perfil** na engrenagem para renomear, substituir o token ou remover o perfil selecionado. Um token inválido não substitui o anterior. A remoção apaga o token do cofre e, se houver outro perfil salvo, seleciona o primeiro restante em ordem de cadastro.

## Uso

- **Tarefas.** Escolha Workspace, Space e List. As listas podem estar diretamente no Space ou dentro de pastas. Carregue páginas adicionais para ampliar os filtros de responsável, status e prioridade. Em **Filtros → Escolher lista de sprint**, selecione a lista que representa a sprint no mesmo Workspace. A visualização mostra a interseção com a lista aberta, considerando tarefas que pertencem a várias listas. [API de tarefas em listas](https://developer.clickup.com/reference/gettasks)
- **Detalhes.** Abra uma tarefa ou subtarefa para ler a descrição, os campos personalizados e os comentários. Use **Salvar status** para aplicar um status da lista de origem. A disponibilidade segue as permissões da sua conta no ClickUp.
- **Worktrees.** Abra **Worktrees e agentes**, selecione um projeto Git e, se necessário, informe a branch base. **Criar worktree** usa a configuração de setup do Orca e vincula a worktree à tarefa. Se a resposta da criação for perdida, confira a worktree esperada e vincule a existente pelo painel.
- **Agentes.** Use o workspace atual ou uma worktree vinculada. Escolha um dos agentes CLI suportados pelo painel e instalados no destino. Revise o contexto antes de iniciar a sessão. Para um agente CLI que já está aberto, **Inserir no terminal** preenche o texto em uma linha para revisão e aguarda você pressionar Enter. Comentários e campos personalizados são opcionais. A seção **Sessões vinculadas** permite voltar às sessões iniciadas pelo plugin enquanto os respectivos terminais estiverem disponíveis.

Os tokens ficam no cofre do Orca. Os vínculos de worktrees e sessões ficam no armazenamento local do plugin e são compartilhados entre perfis com acesso à mesma tarefa. A integração usa a API pública do ClickUp v2.

## Desenvolvimento e validação

Use Node.js 22.18 ou superior, npm e a CLI do Orca Desktop com os recursos do SDK instalados. Essas ferramentas são usadas para desenvolver e testar. O Orca carrega o plugin diretamente da pasta.

- `src/panel/` contém a aba ClickUp, os componentes e o estado de cada fluxo.
- `src/clickup/` contém o cliente HTTP e a normalização das respostas.
- `src/worker/` contém os handlers de autenticação, ClickUp e ações no Orca.
- `src/shared/` contém o contrato entre painel e worker e a preparação do contexto.
- `tests/` contém os testes e fixtures. Os cenários de renderização ficam junto à entrada do painel, em `src/panel/panel.check.ts`.

```sh
npm ci
orca plugin types . --json
npm run lint
npm run typecheck
orca plugin validate . --json
orca plugin test . --json
orca plugin check . --json
```

O Oxlint verifica o código e os testes. Problemas de correção, imports de tipo implícitos e arquivos com mais de um componente ou classe falham no lint. Padrões suspeitos aparecem como avisos. A checagem TypeScript usa os tipos gerados pelo SDK em `.orca/`.

Os testes simulam respostas do ClickUp e as chamadas ao host Orca. Para validar ao vivo, use um token próprio, uma lista de teste e um projeto Git de teste. Conecte o token, percorra a hierarquia, cruze uma sprint com tarefas em múltiplas listas, leia detalhes e altere o status de uma tarefa de teste. Em seguida, crie uma worktree, inicie uma sessão com contexto, insira contexto em um agente aberto e reabra o painel para conferir os vínculos.

## Licença e atribuição

Apache 2.0. O cliente, a navegação, a paginação e a normalização de contexto adaptam código do módulo ClickUp do Avlye de Gabriel Almir. [Herdr Avlye](https://github.com/gabrielalmir/herdr-avlye/tree/7553fdb36c5b7ab2126b45c59602b88d8756cb22/mods/clickup-panel)
