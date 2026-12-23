# Tribo Manavi · site do clã

Site estático (HTML/CSS/JS) do clã `#2R2RV022J`. Os dados do jogo vêm ao vivo de uma
função da Vercel (`api/dados.py`), guardados por no máximo 5 min.

## Páginas

| Arquivo | O que tem |
|---|---|
| `index.html` | banner do clã, guerra agora, guerras do clã, próximos eventos, destaques, avisos |
| `entrar.html` | tag (copiar), abrir no jogo, requisitos, vagas abertas, por que entrar, botão WhatsApp do líder |
| `guerra.html` | placar, bases inimigas que faltam 3★, quem não atacou, quem atacou quem (com espelho), quem está dentro da guerra, histórico, regras |
| `liga.html` | CWL: tabela do grupo, nossas rodadas, regras de escalação e bônus |
| `eventos.html` | Raid, CWL, Jogos do Clã, fim da temporada (contagem regressiva), último Raid, Raids anteriores e participação |
| `membros.html` | tabela ordenável com ícone do CV, liga e doações + destaques; toque no nome abre o perfil |
| `sobre.html` | história do clã, regras, liderança (automática), FAQ, glossário |

## Como funciona

1. `js/site.js` pede `api/dados`, uma função Python da Vercel (`api/dados.py`).
2. A função roda `coletar()` de `ferramentas/atualizar_dados.py`, que busca a API oficial.
3. A Vercel guarda a resposta por 5 min, então a API do jogo é chamada no máximo
   uma vez a cada 5 min, não a cada visita. Precisa da variável `COC_TOKEN` no projeto da Vercel.
4. Se a função falhar, o site usa o `dados.json` do repositório, que o
   `.github/workflows/dados.yml` atualiza quando o GitHub roda (o agendamento dele é irregular).

Nada precisa estar instalado no seu PC.

## Configurar (uma vez só)

1. Em **developer.clashofclans.com**, crie a conta e uma chave (Create New Key).
   No campo de IP coloque **45.79.218.79** (proxy da RoyaleAPI, que o script usa).
2. No GitHub: repositório → Settings → Secrets and variables → Actions → New repository secret.
   Nome: `COC_TOKEN`. Valor: a chave. **Nunca** cole a chave em arquivo ou chat.
3. Aba Actions → "Atualizar dados do clã" → **Run workflow** para a primeira rodada.
4. Conecte o repositório na Vercel (sem build, raiz do projeto).

## O que preencher

Procure por `[PREENCHER` nos arquivos:

- `index.html`: avisos da liderança
- `entrar.html`: outros requisitos; botão WhatsApp já aponta para o líder (14) 99715-8695
- `liga.html`: quem joga a CWL e regra das medalhas bônus
- `sobre.html`: regras da casa e respostas do FAQ

## Testar sem a chave

- `index.html?exemplo` (vale em qualquer página) usa `ferramentas/exemplo.json`, que tem dados **falsos**.
- Testes do script: `python ferramentas/test_atualizar_dados.py`
- Regerar o exemplo: `python ferramentas/test_atualizar_dados.py --exemplo`

## Limites conhecidos

- Pontos dos Jogos do Clã não existem na API: o calendário de eventos é calculado pela regra do jogo.
- O GitHub pode atrasar a rodada agendada alguns minutos.
- O histórico só aparece com o registro de guerra público no jogo (está público).
- Este material não é oficial e não é endossado pela Supercell (aviso no rodapé de todas as páginas).
