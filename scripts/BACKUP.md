# Backup semanal no Windows

O script cria cópias criptografadas com AES-256-GCM. Guarde a frase secreta em um
gerenciador de senhas separado dos arquivos. A configuração da automação é
protegida pelo DPAPI do usuário atual do Windows.

## Preparação

Instale Node.js e ferramentas PostgreSQL compatíveis com o servidor
(`pg_dump` e `pg_restore`, versão 17 ou superior). Obtenha a URI PostgreSQL
em **Connect** no Supabase, usando Session pooler ou conexão direta. A URI
contém a senha do banco. Digite-a apenas no terminal quando solicitada.

Na raiz do projeto, substitua a referência pelo identificador do seu projeto.

```powershell
$env:MEU_ESPACO_PROJECT_REF = 'REFERENCIA_DO_PROJETO'
node scripts/weekly-backup.mjs setup
```

O assistente solicita a pasta das ferramentas, a URI e a frase secreta. Ele
verifica a primeira cópia e oferece agendamento às sextas às 19h. A tarefa
requer o usuário conectado ao Windows. O resultado fica em
`%LOCALAPPDATA%\MeuEspacoBackups\status.log`.

O destino padrão é `%LOCALAPPDATA%\MeuEspacoBackups\backups`. São mantidas as
quatro cópias mais recentes produzidas pelo script. Uma cópia externa desconectada
após o uso reduz a exposição a ransomware. Não publique arquivos de backup.

## Verificação e extração

```powershell
node scripts/weekly-backup.mjs run
node scripts/weekly-backup.mjs verify "C:\caminho\copia.meubak"
node scripts/weekly-backup.mjs extract "C:\caminho\copia.meubak" "C:\pasta-vazia"
```

Em outro computador, defina a referência do projeto e, se necessário, `PG_BIN`
com a pasta bin do PostgreSQL. A extração gera `database.dump` sem criptografia.
Proteja e remova o arquivo quando terminar.

O dump inclui public, app_private, app_security e auth. Contém dados de
autenticação sensíveis. Restaure seletivamente em um ambiente de teste
compatível. O esquema auth é gerenciado pelo Supabase e não deve ser restaurado
integralmente sobre um projeto ativo. Revise sessões, políticas e permissões.
Configurações da plataforma, segredos do Vault, arquivos do Storage e histórico
de migrações exigem proteção separada.

## Teste local de recuperação

Com PostgreSQL local ativo em `127.0.0.1:55432`, defina
`MEU_ESPACO_PROJECT_REF` e execute

```powershell
node scripts/restore-test.mjs
```

Informe a senha do usuário postgres local e a frase secreta do backup apenas no
terminal. O teste usa a cópia mais recente do destino padrão. Para outro destino,
defina `MEU_ESPACO_BACKUP_DIR`. Se necessário, defina `PG_BIN` com a pasta bin.
O teste cria um banco temporário, compara contagens e conteúdo e tenta removê-lo
ao terminar. Se a remoção falhar, informa o nome do banco.

O teste local não valida login, RLS ou serviços gerenciados. Esses itens exigem
um projeto Supabase de homologação. O teste manipula dados reais localmente.

[Guia de backup e restauração do Supabase](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)
