# TacticalBoard Broadcast

Sistema completo e **self-hosted** de campo tático interativo para análise de futebol ao vivo — estilo Globo/SporTV.  
Operado via **Tablet** (touch / Apple Pencil / S-Pen) e exibido em tempo real como **Clean Feed** no **vMix** (Browser Input).

---

## 1. Arquitetura

```
planejamento_futebolshow/
├── package.json            # Scripts unificados (instalar, dev, build, start)
├── server/
│   ├── index.js            # Express + Socket.io + REST API de clubes (0.0.0.0:3000)
│   ├── db.js               # Banco de dados SQLite (clubes, jogadores, formações, estado)
│   ├── stateManager.js     # Estado global (gameState) sincronizado com SQLite
│   ├── tacticalboard.db    # Banco SQLite criado automaticamente (4 clubes seed)
│   └── uploads/            # Logomarcas/escudos salvos em arquivo local
└── client/
    ├── public/
    │   ├── manifest.json   # Configuração PWA (fullscreen paisagem no tablet)
    │   ├── icon-192.png
    │   └── icon-512.png
    └── src/
        ├── pages/
        │   ├── LandingPage.jsx   # Tela inicial (/) com IPs e atalhos rápidos
        │   ├── ControlPage.jsx   # Interface do Comentarista (/control)
        │   └── VmixPage.jsx      # Saída Broadcast limpa (/vmix)
        ├── components/
        │   ├── TacticalStage.jsx      # Motor unificado + interpolação 60fps
        │   ├── PitchSVG.jsx           # Gramado Broadcast (2D, 3D leve, Alpha)
        │   ├── PlayerToken.jsx        # Camisas/tokens com nomes e números
        │   ├── TelestratorCanvas.jsx  # Desenho ao vivo sincronizado ponto a ponto
        │   ├── TeamManagerModal.jsx   # Gestão de times, escudos e substituições
        │   └── FormationDrawer.jsx    # Presets táticos e formações salvas
        └── lib/
            ├── formations.js          # 9 sistemas pré-definidos (11 e Fut7)
            ├── pitchCoords.js         # Geometria normalizada 1920x1080
            ├── smooth.js              # Suavização de traços Bezier e hit-test
            └── socket.js              # Conexão Socket.io com reconexão automática
```

---

## 2. Instalação

Na raiz do projeto:

```bash
npm run install:all
```

Isso instala as dependências da raiz, do `server/` e do `client/`.

---

## 3. Como Executar

### Modo Produção (Recomendado para o programa ao vivo)
Gera o build otimizado do React e serve **tudo em uma única porta (`3000`)**:

```bash
npm run build
npm start
```

- **Tela inicial / IPs:** `http://localhost:3000`
- **vMix (Clean Feed):** `http://localhost:3000/vmix`
- **Tablet (Controlador):** `http://[IP-DO-PC]:3000/control`

### Modo Desenvolvimento (com Hot Reload)
Sobe o servidor Socket.io (`:3000`) e o Vite (`:5173`) juntos:

```bash
npm run dev
```

*(No modo dev, o Vite também escuta em `0.0.0.0:5173` com proxy automático para `/socket.io` e `/api`.)*

---

## 4. Como Descobrir o IP Local do PC

1. **Automático:** Ao iniciar `npm start`, o terminal exibe imediatamente a URL pronta do Tablet (ex: `http://192.168.0.25:3000/control`). Você também pode ver o IP clicando no badge **ONLINE** dentro de `/control` ou acessando `http://localhost:3000`.
2. **Manual (Windows PowerShell/CMD):**
   ```powershell
   ipconfig
   ```
   Procure por **Endereço IPv4** na interface Wi-Fi ou Ethernet ativa.

> **Firewall do Windows:** Na primeira execução, se o Windows perguntar sobre acesso de rede para `Node.js`, marque **Redes privadas** e permita o acesso na porta `3000`.

---

## 5. Configuração no vMix (Browser Input)

1. No vMix, clique em **Add Input → Web Browser**.
2. **URL:** `http://localhost:3000/vmix`
3. **Width:** `1920` | **Height:** `1080`
4. Deixe **Disable Mouse** ou **Read Only** (opcional — a rota `/vmix` já oculta o cursor e bloqueia scrollbars automaticamente).
5. **Fundo Transparente (Alpha):** Quando selecionar **Transparente** no painel do tablet, o Browser Input do vMix transmite canal alfa real para sobrepor jogadores e desenhos em cima do vídeo/replay!
6. Se o vMix recarregar a página, o servidor reenvia imediatamente o estado atual completo (`gameState`).

---

## 6. Modo App no Tablet (PWA Tela Cheia)

Conecte o tablet na **mesma rede Wi-Fi** do PC do vMix e abra `http://[IP-DO-PC]:3000/control`.

- **iPad (Safari):** Toque no ícone **Compartilhar → Adicionar à Tela de Início**. Abra pelo novo ícone criado — ele abrirá em tela cheia paisagem sem barra de endereço e sem zoom acidental.
- **Android (Chrome):** Toque nos **3 pontos → Instalar aplicativo / Adicionar à tela inicial**.

---

## 7. Recursos Incluídos

- **Dual-View em Tempo Real:** Controle touch em `/control` e Clean Feed 16:9 interpolado (60fps + easing suave em trocas de formação) em `/vmix`.
- **Modos de Fundo do vMix:** Campo Completo (2D), Campo com Perspectiva 3D leve (tokens verticais AR) e Fundo Transparente (Alpha, com opção de linhas guia).
- **Gestão Completa de Times:** Edição de nome, sigla (3 letras), cores da camisa/borda/número, upload de escudo (comprimido automaticamente) e elenco completo (11 titulares + reservas) com substituição por **arrastar e soltar** ou **toque no reserva → toque no titular**.
- **9 Formações Pré-definidas:** `4-3-3`, `4-4-2 Linha`, `4-4-2 Losango`, `4-2-3-1`, `3-5-2`, `3-4-2-1`, `3-4-3`, `5-3-2` e `1-2-4 (Fut7)`.
- **Formações Customizadas & Inversão:** Salve qualquer posicionamento atual (ex: *"Escanteio Ofensivo"*, *"Saída de Bola 3+1"*), recarregue com animação fluida e inverta os lados de ataque com 1 clique.
- **Telestrator Profissional:** Caneta livre suavizada, Seta Reta, Seta Curva (com inversão de arco), Linha Tracejada (corrida sem bola), Círculo/Spotlight, Polígono/Zona Sombreada, 5 cores rápidas, 3 espessuras, Borracha, Undo/Redo e botão **Limpar** com fade-out suave no vMix.
- **Dados Mock Prontos:** Dois elencos completos (**Rubro FC `RUB`** vs **Celeste FC `CEL`**) já configurados no `server/data.json` para teste imediato.
