# Validador Tributário

Aplicação independente em React para testar a [Calculadora de Tributos da Receita Federal](https://github.com/ReceitaFederal/calculadora-rtc-regime-regular) antes de integrar o cálculo de IBS e CBS a um ERP. O motor de cálculo é o do regime regular. O frontend envia a operação e exibe os valores retornados pela API.

![Simulação com dois itens na calculadora](preview.png)

## Conta e histórico por empresa

Com Supabase configurado, clique em **Entrar** para criar uma conta ou usar e-mail e senha. Se a confirmação por e-mail estiver ativa, abra o link no navegador que iniciou o cadastro. O acesso por link também está disponível para contas existentes.

Cada conta pode cadastrar várias empresas. O nome da empresa ativa abre o seletor. Para consultar o mesmo histórico em outro dispositivo, entre na mesma conta e selecione a empresa desejada. A troca de empresa limpa a visão dos arquivos abertos. Não há compartilhamento entre contas distintas.

O modo visitante continua disponível. Em **Dashboard → Histórico**, a opção **Copiar histórico local** envia todos os resumos locais à empresa ativa após confirmação. Use-a somente quando todos os registros pertencerem à mesma empresa. Os originais locais são mantidos. A cópia repetida para a mesma empresa ignora registros já existentes.

O histórico autenticado usa PostgreSQL com políticas por usuário. A sincronização ocorre após gravações, ao voltar à janela ou ao clicar em **Atualizar histórico**. Se houver erro, tente novamente antes de sair. Os dados ainda não sincronizados ficam na memória da aba. Consulte a [configuração do Supabase](supabase/README.md).

## O que testar

### [Dashboard de inconsistências](https://validador-tributario.vercel.app/#dashboard)

Valide um lote e compare uma NF-e na mesma aba. Abra **Dashboard** para conferir os gráficos, filtrar os motivos e exportar as pendências selecionadas em Excel. Para conhecer o painel sem importar arquivos, clique em **Ver demonstração** na tela inicial do dashboard.

O percentual central usa todos os registros da respectiva origem. Os valores em reais incluem apenas itens comparáveis. O saldo é a diferença entre ERP e calculadora. A soma absoluta acumula as diferenças sem compensar sinais opostos. Não some IBS total com suas parcelas estadual e municipal.

Cada nova validação substitui o resultado atual da mesma ferramenta. Trocar de arquivo ou alterar parâmetros invalida a visão atual. Os detalhes desaparecem ao recarregar ou fechar a aba.

### [Histórico de validações](https://validador-tributario.vercel.app/#historico)

No modo visitante, as execuções concluídas geram resumos no armazenamento local do navegador. Eles incluem contagens, motivos do lote, diferenças financeiras agregadas, datas e versão da calculadora. Arquivos originais, nomes e identificadores de produtos ficam fora do histórico. Quem usa o mesmo perfil pode consultar os resumos. Os dados não sincronizam entre dispositivos e podem ser apagados pelo navegador. Exporte as execuções antes de limpar o armazenamento.

Filtre pela data de execução e compare duas rodadas da mesma origem. A taxa do lote considera inconsistentes e incompletos entre produtos verificados. A taxa da NF-e considera itens divergentes entre comparados. Sem itens avaliados, a taxa fica indefinida. O gráfico mostra até 12 execuções em torno da selecionada. Testes com exemplos internos ficam separados das importações. A demonstração do dashboard não gera registros. Execute os testes com `node --test`.

### [Produtos em lote](https://validador-tributario.vercel.app/#produtos)

Importe Excel (.xlsx) ou CSV de até 10 MB. A primeira linha contém os cabeçalhos. Selecione a aba, confirme NCM, CST de IBS/CBS, cClassTrib e a data de referência. Código e nome do produto são opcionais. Prefira colunas de texto para preservar zeros à esquerda. Ative a recomposição de zeros apenas se a planilha tiver perdido esses dígitos.

O arquivo é processado no navegador. O sistema consulta as listas vigentes, verifica o vínculo entre CST e cClassTrib e envia uma consulta para cada combinação distinta de NCM e classificação aprovada nas etapas anteriores. Uma falha de comunicação fica separada das inconsistências. O relatório Excel inclui todas as linhas, mesmo ao filtrar a tela.

O exemplo usa 01/01/2026. Para executar os testes automatizados do lote, rode `node --test produtos.test.js`.

O Web Analytics registra visualizações das seções em produção. O painel é privado. A integração usa caminhos fixos e não inclui os valores da planilha nas métricas.

### Outras ferramentas

- **[Conferência de NF-e](https://validador-tributario.vercel.app/#nfe)** — importe uma nota modelo 55 ou clique em **Testar exemplo** e depois em **Comparar valores**. O exemplo fictício contém uma diferença de R$ 0,10 na CBS do segundo item.
- A tela usa a data de emissão e sugere um município. Confira o local e a data do fato gerador antes de enviar. O navegador extrai os componentes financeiros, os códigos fiscais e os dados de quantidade e unidade. A API recebe esses campos e recalcula a base. O XML completo permanece no dispositivo.
- A diferença é o valor do ERP menos o da calculadora. O comparativo considera somente itens com valores disponíveis nos dois lados. Operações especiais, notas do Simples e grupos incompletos podem exigir revisão manual. A ferramenta não valida assinatura nem autorização da NF-e.

- **Simulação** — edite NCM, CST, classificação, quantidade, unidade e base por item. Expanda o resultado para consultar a memória de cálculo ou baixar o JSON.
- **Classificação fiscal** — consulte a compatibilidade de NCM e cClassTrib na data do fato gerador.
- **Explorador da API** — pesquise operações GET e POST a partir do OpenAPI. Para corpos mais complexos, consulte os exemplos no Swagger.

### Por que conferir cada item?

Com a versão 1.7.3 e a base V0074, o exemplo de 01/01/2026 soma R$ 2,70 de CBS e R$ 0,30 de IBS. Adicione um terceiro item com NCM 24021000, CST 000, classificação 999999 e base de R$ 50. A API de observabilidade pode retornar HTTP 200 com erro REG-005 no terceiro item. O total de R$ 3,00 abrange apenas os dois itens calculados.

## Execução local

Use Node 22.12+ ou 24, npm e Docker. Se a API já estiver em 127.0.0.1:18080, pule os comandos Docker.

```sh
git clone https://github.com/vbpassosdev/validador-tributario.git
cd validador-tributario
docker build -t rtc-regular ./backend
docker run -d --name rtc-regular -e PORT=8080 -p 127.0.0.1:18080:8080 rtc-regular
npm ci
npm run dev
```

Abra http://127.0.0.1:5178 após a inicialização do Java. Para usar outra API, defina RTC_URL antes de iniciar o Vite, sem o sufixo /api. O build do frontend usa `npm run build`.

## Arquitetura

O arquivo vercel.json encaminha /api para um serviço de contêiner e as demais rotas para o Vite. O Dockerfile fixa a revisão do código oficial e gera o SQLite com Flyway. Para atualizar as regras, revise a versão da calculadora e reconstrua a imagem.

Projeto experimental sem vínculo institucional com a Receita Federal. Use dados fictícios e não envie documentos reais à demonstração pública. A ferramenta não substitui a validação fiscal da operação.


