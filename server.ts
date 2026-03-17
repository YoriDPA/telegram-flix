import express from 'express';
import { createServer as createViteServer } from 'vite';
import { TelegramClient, Api } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';
import bigInt from 'big-integer';
import cors from 'cors';
import path from 'path';

const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.use(cors({
  exposedHeaders: ['Content-Range', 'Accept-Ranges', 'Content-Length', 'Content-Type', 'Content-Disposition'],
}));
app.get('/api/config', (req, res) => {
  res.json({
    apiId: process.env.TG_API_ID || '',
    apiHash: process.env.TG_API_HASH || ''
  });
});

app.use(express.json());

// In-memory cache for Telegram clients
const clients = new Map<string, TelegramClient>();

async function getClient(sessionStr: string, apiId: number, apiHash: string): Promise<TelegramClient> {
  if (clients.has(sessionStr)) {
    const client = clients.get(sessionStr)!;
    if (!client.connected) {
      await client.connect();
    }
    return client;
  }
  const session = new StringSession(sessionStr);
  const client = new TelegramClient(session, apiId, apiHash, {
    connectionRetries: 5,
  });
  await client.connect();
  clients.set(sessionStr, client);
  return client;
}

// Temporary storage for auth flow
const authFlows = new Map<string, TelegramClient>();

app.post('/api/auth/sendCode', async (req, res) => {
  try {
    const { phone, apiId, apiHash } = req.body;
    if (!phone || !apiId || !apiHash) {
      return res.status(400).json({ error: 'Missing parameters' });
    }

    const client = new TelegramClient(new StringSession(''), Number(apiId), apiHash, {
      connectionRetries: 5,
    });
    await client.connect();
    
    const result = await client.sendCode(
      {
        apiId: Number(apiId),
        apiHash: apiHash,
      },
      phone
    );
    
    // Store the client temporarily for the sign-in step
    authFlows.set(phone, client);
    
    res.json({ phoneCodeHash: result.phoneCodeHash });
  } catch (error: any) {
    console.error('SendCode Error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/auth/signIn', async (req, res) => {
  try {
    const { phone, phoneCodeHash, code } = req.body;
    const client = authFlows.get(phone);
    if (!client) {
      return res.status(400).json({ error: 'Auth flow not found. Request code again.' });
    }

    await client.invoke(
      new Api.auth.SignIn({
        phoneNumber: phone,
        phoneCodeHash,
        phoneCode: code,
      })
    );

    const sessionString = (client.session as StringSession).save();
    clients.set(sessionString, client);
    authFlows.delete(phone);

    res.json({ sessionString });
  } catch (error: any) {
    if (error.message.includes('SESSION_PASSWORD_NEEDED')) {
      res.status(401).json({ error: 'SESSION_PASSWORD_NEEDED' });
    } else {
      console.error('SignIn Error:', error);
      res.status(500).json({ error: error.message });
    }
  }
});

app.post('/api/auth/password', async (req, res) => {
  try {
    const { phone, password } = req.body;
    const client = authFlows.get(phone);
    if (!client) {
      return res.status(400).json({ error: 'Auth flow not found.' });
    }

    await client.signInWithPassword({
      apiId: client.apiId,
      apiHash: client.apiHash,
    }, {
      password: () => password,
      onError: (err) => { throw err; }
    });

    const sessionString = (client.session as StringSession).save();
    clients.set(sessionString, client);
    authFlows.delete(phone);

    res.json({ sessionString });
  } catch (error: any) {
    console.error('Password Error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/chats', async (req, res) => {
  try {
    const { session, apiId, apiHash } = req.query;
    if (!session || !apiId || !apiHash) return res.status(400).json({ error: 'Missing credentials' });

    const client = await getClient(String(session), Number(apiId), String(apiHash));
    const dialogs = await client.getDialogs({ limit: 50 });
    
    const chats = dialogs.map(d => ({
      id: d.id?.toString(),
      title: d.title,
      isChannel: d.isChannel,
      isGroup: d.isGroup,
    }));
    
    res.json(chats);
  } catch (error: any) {
    console.error('Chats Error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/videos', async (req, res) => {
  try {
    const { session, apiId, apiHash, chatId } = req.query;
    if (!session || !apiId || !apiHash || !chatId) return res.status(400).json({ error: 'Missing parameters' });

    const client = await getClient(String(session), Number(apiId), String(apiHash));
    
    // Fetch messages containing video documents
    const messages = await client.getMessages(String(chatId), {
      limit: 100,
      filter: new Api.InputMessagesFilterVideo(),
    });

    const videos = messages.map(m => {
      let duration = 0;
      let fileName = 'Unknown Video';
      let size = 0;
      
      if (m.media && m.media instanceof Api.MessageMediaDocument) {
        if (m.media.document instanceof Api.Document) {
          size = Number(m.media.document.size);
          const attrs = m.media.document.attributes;
          for (const attr of attrs) {
            if (attr instanceof Api.DocumentAttributeVideo) {
              duration = attr.duration;
            } else if (attr instanceof Api.DocumentAttributeFilename) {
              fileName = attr.fileName;
            }
          }
        }
      }

      return {
        id: m.id,
        text: m.message || fileName,
        date: m.date,
        duration,
        size,
        fileName,
      };
    }).filter(v => v.fileName.toLowerCase().endsWith('.mp4'));

    res.json(videos);
  } catch (error: any) {
    console.error('Videos Error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/stream', async (req, res) => {
  try {
    const { session, apiId, apiHash, chatId, messageId } = req.query;
    if (!session || !apiId || !apiHash || !chatId || !messageId) {
      return res.status(400).send('Missing parameters');
    }

    const client = await getClient(String(session), Number(apiId), String(apiHash));
    
    const messages = await client.getMessages(String(chatId), {
      ids: [Number(messageId)],
    });

    if (!messages.length || !messages[0].media) {
      return res.status(404).send('Video not found');
    }

    const media = messages[0].media;
    let size = 0;
    let mimeType = 'video/mp4';
    let fileName = '';
    let document: Api.Document | null = null;
    if (media instanceof Api.MessageMediaDocument && media.document instanceof Api.Document) {
      document = media.document;
      size = Number(document.size);
      mimeType = document.mimeType || 'video/mp4';
      
      const attrs = document.attributes;
      for (const attr of attrs) {
        if (attr instanceof Api.DocumentAttributeFilename) {
          fileName = attr.fileName;
        }
      }
    } else {
      return res.status(400).send('Not a valid document');
    }

    if (!document) {
      return res.status(400).send('Not a valid document');
    }

    // List of common video formats we allow
    const allowedExtensions = ['.mp4', '.mkv', '.avi', '.mov', '.webm'];
    const isSupported = allowedExtensions.some(ext => fileName.toLowerCase().endsWith(ext));
    
    if (!isSupported && !mimeType.startsWith('video/')) {
      return res.status(415).send('Formato de vídeo não suportado diretamente pelo navegador');
    }

    const range = req.headers.range;
    console.log(`Stream requested: chatId=${chatId}, messageId=${messageId}, range=${range}`);
    
    if (!range) {
      res.writeHead(200, {
        'Content-Length': size,
        'Content-Type': mimeType,
        'Accept-Ranges': 'bytes',
        'Content-Disposition': fileName ? `inline; filename="${encodeURIComponent(fileName)}"` : 'inline',
        'Cache-Control': 'no-store',
      });
      
      let isCancelled = false;
      req.on('close', () => {
        isCancelled = true;
      });

      for await (const chunk of client.iterDownload({
        file: document,
        requestSize: 1024 * 1024,
      })) {
        if (isCancelled) break;
        res.write(chunk as Buffer);
      }
      res.end();
      return;
    }

    const parts = range.replace(/bytes=/, "").split("-");
    let start = parseInt(parts[0], 10);
    let end = parts[1] ? parseInt(parts[1], 10) : size - 1;
    
    if (isNaN(start)) {
      start = size - end;
      end = size - 1;
    }
    
    if (start >= size) {
      res.status(416).send('Requested range not satisfiable\n'+start+' >= '+size);
      return;
    }
    
    const chunksize = (end - start) + 1;

    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunksize,
      'Content-Type': mimeType,
      'Content-Disposition': fileName ? `inline; filename="${encodeURIComponent(fileName)}"` : 'inline',
      'Cache-Control': 'no-store',
    });
    
    console.log(`Sending range: ${start}-${end}/${size} (chunksize: ${chunksize})`);

    // Stream the file using iterDownload
    const requestSize = 512 * 1024; // 512KB chunks
    const alignedStart = Math.floor(start / requestSize) * requestSize;
    const skipBytes = start - alignedStart;
    const alignedEnd = Math.ceil((end + 1) / requestSize) * requestSize;
    const limit = Math.ceil((alignedEnd - alignedStart) / requestSize);

    let bytesSent = 0;
    let isCancelled = false;
    
    req.on('close', () => {
      isCancelled = true;
    });

    let bytesToSkip = skipBytes;

    for await (const chunk of client.iterDownload({
      file: document,
      offset: bigInt(alignedStart),
      limit: limit,
      requestSize: requestSize,
      fileSize: bigInt(size),
    })) {
      if (isCancelled) {
        console.log('Stream cancelled by client');
        break;
      }
      
      let data = Buffer.from(chunk);
      
      if (bytesToSkip > 0) {
        if (data.length <= bytesToSkip) {
          bytesToSkip -= data.length;
          continue;
        } else {
          data = data.slice(bytesToSkip);
          bytesToSkip = 0;
        }
      }
      
      const remaining = chunksize - bytesSent;
      if (data.length > remaining) {
        data = data.slice(0, remaining);
      }
      
      res.write(data);
      bytesSent += data.length;
      if (bytesSent >= chunksize) {
        console.log(`Finished sending chunk: ${bytesSent} bytes`);
        break;
      }
    }
    res.end();

  } catch (error: any) {
    console.error('Stream Error:', error);
    if (!res.headersSent) {
      res.status(500).send(error.message);
    } else {
      res.end();
    }
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
