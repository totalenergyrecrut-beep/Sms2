const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');
const cookieParser = require('cookie-parser');

const app = express();
const PORT = process.env.PORT || 3000;

// Ajuste dinâmico para o Render: Usa o volume persistente se existir, caso contrário usa a pasta local
const DATA_DIR = process.env.RENDER_VOLUME_MOUNT_PATH || path.join(__dirname, 'data');
const LOGS_FILE = path.join(DATA_DIR, 'logs.json');

// Credenciais de administrador
const ADMIN_USER = "betango";
const ADMIN_KEY = "patorab200";

// Permite que o Express confie no proxy reverso do Render para validar cookies "secure: true"
app.set('trust proxy', 1);

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser('segredo_do_laboratorio_123'));

const verificarAutenticacao = (req, res, next) => {
    if (req.signedCookies && req.signedCookies.admin_session === ADMIN_USER) {
        return next();
    }
    return res.status(401).json({ error: "Acesso negado. Autenticação estrita necessária." });
};

app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/admin/login', (req, res) => {
    res.sendFile(path.join(__dirname, 'view', 'admin.html'));
});

app.post('/api/admin/login', (req, res) => {
    const { username, key } = req.body;

    if (username === ADMIN_USER && key === ADMIN_KEY) {
        res.cookie('admin_session', ADMIN_USER, {
            signed: true,
            httpOnly: true,
            secure: true, // Obrigatório em produção no Render (HTTPS)
            maxAge: 2 * 60 * 60 * 1000,
            sameSite: 'lax'
        });
        return res.json({ success: true, message: "Autenticado com sucesso." });
    }
    return res.status(401).json({ success: false, error: "Credenciais de administrador inválidas." });
});

app.post('/api/admin/logout', (req, res) => {
    res.clearCookie('admin_session');
    return res.json({ success: true, message: "Sessão encerrada com sucesso." });
});

app.get('/api/admin/verificar', (req, res) => {
    if (req.signedCookies && req.signedCookies.admin_session === ADMIN_USER) {
        return res.json({ authenticated: true });
    }
    return res.json({ authenticated: false });
});

// Endpoint de Captura Robusto
app.post('/captura', (req, res) => {
    const user = req.body.user || req.body.username;
    const pass = req.body.pass || req.body.password;

    const newLog = {
        id: Date.now(),
        usuarioTeste: user || "Não preenchido",
        senhaFicticia: pass || "Não preenchido",
        timestamp: new Date().toISOString()
    };

    // Cria a pasta de dados caso ela não exista no volume
    if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
    }

    let logs = [];
    if (fs.existsSync(LOGS_FILE)) {
        try {
            const fileData = fs.readFileSync(LOGS_FILE, 'utf8');
            logs = fileData.trim() ? JSON.parse(fileData) : [];
        } catch (error) {
            logs = [];
        }
    }

    logs.push(newLog);

    fs.writeFile(LOGS_FILE, JSON.stringify(logs, null, 2), (err) => {
        if (err) {
            return res.status(500).json({ error: "Falha ao persistir simulação localmente." });
        }
        return res.json({ success: true, message: "Dados registados no laboratório." });
    });
});

app.get('/api/testes', verificarAutenticacao, (req, res) => {
    if (!fs.existsSync(LOGS_FILE)) {
        return res.json([]);
    }
    fs.readFile(LOGS_FILE, 'utf8', (err, data) => {
        if (err) {
            return res.status(500).json({ error: "Erro crítico ao ler ficheiro de registos." });
        }
        return res.json(data.trim() ? JSON.parse(data) : []);
    });
});

app.delete('/api/testes', verificarAutenticacao, (req, res) => {
    fs.writeFile(LOGS_FILE, JSON.stringify([], null, 2), (err) => {
        if (err) {
            return res.status(500).json({ error: "Incapaz de limpar histórico atual." });
        }
        return res.json({ success: true });
    });
});

app.listen(PORT, () => {
    console.log(`\n==================================================`);
    console.log(`🚀 LABORATÓRIO WEB ONLINE E TOTALMENTE OPERACIONAL`);
    console.log(`👉 Porta ativa no Render: ${PORT}`);
    console.log(`==================================================\n`);
});
