# Supabase Auth e PostgreSQL

## Projeto hospedado

1. Em um projeto dedicado, aplique a migração de [empresas e validações](migrations/20261218194000_historico_empresas.sql) pelo SQL Editor ou via Supabase CLI com o projeto vinculado. A migração requer os papéis padrão do Supabase e a tabela auth.users.
2. Em Authentication, habilite e-mail e configure o Site URL e os redirecionamentos para https://validador-tributario.vercel.app/ e os endereços de desenvolvimento necessários. Para uso público, configure a entrega de e-mails do projeto e verifique a confirmação das contas.
3. Defina VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY no ambiente de produção da Vercel e faça um novo deploy. Use a URL da API do projeto e a chave publicável. Não use chave secreta, service_role nem senha do PostgreSQL no frontend.
4. Teste o cadastro, crie empresas distintas e abra uma segunda sessão com a mesma conta. Em uma conta diferente, as empresas e os registros da primeira conta devem permanecer inacessíveis.

## Desenvolvimento

Inicie o Docker e execute npx supabase start na raiz do repositório. Copie a URL da API e a chave publicável da instância local para .env.development.local com os nomes acima. Reinicie npm run dev. Sem essas variáveis, o projeto funciona em modo visitante.

O teste [isolamento.sql](isolamento.sql) deve ser executado em uma instância descartável pelo psql com ON_ERROR_STOP=1. Ele cria usuários dentro de uma transação, testa acesso do titular e isolamento de outra conta e do papel anônimo, e encerra com rollback.

A aplicação armazena nome da empresa, identificador da conta e resumos das validações. O arquivo bruto permanece no navegador. A API fiscal continua recebendo os campos necessários ao cálculo. Os resumos enviados pelo frontend são informativos e não constituem prova fiscal.
