import React, { useState, useEffect, useMemo } from 'react';
import { Film, LogIn, MessageCircle, Play, ArrowLeft, Search, LogOut, ChevronRight, Info, Star, Download } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface Chat {
  id: string;
  title: string;
  isChannel: boolean;
  isGroup: boolean;
}

interface Video {
  id: number;
  text: string;
  date: number;
  duration: number;
  size: number;
  fileName: string;
  tmdbData?: any;
}

const formatBytes = (bytes: number) => {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

const formatDuration = (seconds: number) => {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  return `${m}:${s.toString().padStart(2, '0')}`;
};

const VideoCard = React.memo(({ video, onPlay }: { video: Video, onPlay: () => void }) => {
  const [posterUrl, setPosterUrl] = useState<string | null>(null);
  const [title, setTitle] = useState(video.fileName || 'Vídeo sem nome');
  const [tmdbInfo, setTmdbInfo] = useState<any>(null);

  useEffect(() => {
    if (!video.fileName) return;
    
    // Clean filename
    let cleanName = video.fileName.replace(/\.(mp4|mkv|avi|webm)$/i, '');
    const yearMatch = cleanName.match(/(19\d{2}|20\d{2})/);
    const year = yearMatch ? yearMatch[0] : '';
    
    // Detect Series
    const isSeries = /s(\d{1,2})e(\d{1,2})|(\d{1,2})x(\d{1,2})|temporada\s*(\d{1,2})/i.test(cleanName);
    
    // Remove quality tags
    cleanName = cleanName.split(/(1080p|720p|4k|bluray|web-dl|x264|h264|dual|dublado|legendado|multi|pt-br)/i)[0];
    
    // Remove year
    if (year) {
      cleanName = cleanName.replace(year, '');
    }
    
    // Remove series tags for SEARCH ONLY (to find the show)
    let searchName = cleanName.replace(/s(\d{1,2})e(\d{1,2})|(\d{1,2})x(\d{1,2})|ep(\d{1,2})|temporada\s*\d{1,2}/gi, '').trim();
    
    cleanName = cleanName.replace(/[\._]/g, ' ').trim();
    setTitle(cleanName || video.fileName);

    if (searchName) {
      const tmdbKey = '0018d57d52393857c0141bc4597b30fa';
      // Use search/multi to find both movies and tv shows
      let url = `https://api.themoviedb.org/3/search/multi?api_key=${tmdbKey}&query=${encodeURIComponent(searchName)}&language=pt-BR`;
      
      fetch(url)
        .then(res => res.json())
        .then(data => {
          if (data.results && data.results.length > 0) {
            // Sort to prefer TV shows if we detected series pattern, or movies otherwise
            const sortedResults = data.results.sort((a: any, b: any) => {
              if (isSeries) {
                if (a.media_type === 'tv' && b.media_type !== 'tv') return -1;
                if (b.media_type === 'tv' && a.media_type !== 'tv') return 1;
              } else {
                if (a.media_type === 'movie' && b.media_type !== 'movie') return -1;
                if (b.media_type === 'movie' && a.media_type !== 'movie') return 1;
              }
              return (b.popularity || 0) - (a.popularity || 0);
            });

            const bestMatch = sortedResults[0];
            if (bestMatch.poster_path) {
              setPosterUrl(`https://image.tmdb.org/t/p/w500${bestMatch.poster_path}`);
            }
            if (bestMatch.title || bestMatch.name) {
              const displayTitle = bestMatch.title || bestMatch.name;
              // Keep original season/episode info if present
              const seasonMatch = cleanName.match(/s(\d{1,2})e(\d{1,2})|(\d{1,2})x(\d{1,2})/i);
              setTitle(seasonMatch ? `${displayTitle} ${seasonMatch[0].toUpperCase()}` : displayTitle);
            }
            setTmdbInfo(bestMatch);
          }
        })
        .catch(err => console.error('TMDB error:', err));
    }
  }, [video.fileName]);

  return (
    <motion.div 
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -5 }}
      className="group relative bg-zinc-900 rounded-xl overflow-hidden shadow-lg border border-zinc-800 hover:border-indigo-500/50 transition-all duration-300 flex flex-col"
    >
      <div className="aspect-[2/3] relative overflow-hidden bg-zinc-950">
        {posterUrl ? (
          <img 
            src={posterUrl} 
            alt={title} 
            className="w-full h-full object-cover transform group-hover:scale-110 transition-transform duration-500 opacity-80 group-hover:opacity-100" 
            referrerPolicy="no-referrer" 
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-zinc-800 to-zinc-900">
            <Film size={48} className="text-zinc-700" />
          </div>
        )}
        
        {/* Overlay Gradients */}
        <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-transparent to-transparent opacity-60" />
        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center backdrop-blur-[2px]">
          <button 
            onClick={onPlay}
            className="w-16 h-16 bg-indigo-600 hover:bg-indigo-500 rounded-full flex items-center justify-center text-white transition-all transform scale-90 group-hover:scale-100 shadow-2xl ring-4 ring-white/10"
          >
            <Play size={32} className="ml-1 fill-current" />
          </button>
        </div>

        {/* Badges */}
        <div className="absolute top-2 right-2 flex flex-col gap-1 items-end">
          {tmdbInfo?.vote_average > 0 && (
            <div className="bg-black/80 backdrop-blur-md text-yellow-500 text-[10px] font-bold px-1.5 py-0.5 rounded flex items-center gap-1">
              <Star size={10} fill="currentColor" />
              {tmdbInfo.vote_average.toFixed(1)}
            </div>
          )}
          <div className="bg-black/80 backdrop-blur-md text-white text-[10px] font-medium px-1.5 py-0.5 rounded">
            {formatDuration(video.duration)}
          </div>
        </div>
      </div>

      <div className="p-3 flex-1 flex flex-col bg-zinc-900/50 backdrop-blur-sm border-t border-zinc-800">
        <h3 className="font-medium text-sm text-zinc-100 line-clamp-2 mb-1 group-hover:text-indigo-400 transition-colors" title={video.fileName}>
          {title}
        </h3>
        <div className="mt-auto flex items-center justify-between text-[10px] text-zinc-500 uppercase tracking-widest font-semibold font-mono">
          <span>{formatBytes(video.size)}</span>
          <span className="bg-zinc-800 px-1.5 py-0.5 rounded text-zinc-400">{video.fileName.split('.').pop()}</span>
        </div>
      </div>
    </motion.div>
  );
});

export default function App() {
  const [session, setSession] = useState<string | null>(localStorage.getItem('tg_session'));
  const [apiId, setApiId] = useState(localStorage.getItem('tg_api_id') || '');
  const [apiHash, setApiHash] = useState(localStorage.getItem('tg_api_hash') || '');
  
  const [phone, setPhone] = useState('');
  const [phoneCodeHash, setPhoneCodeHash] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [step, setStep] = useState<'phone' | 'code' | 'password' | 'logged_in'>('phone');
  
  useEffect(() => {
    fetch('/api/config')
      .then(res => res.json())
      .then(data => {
        if (data.apiId && !apiId) setApiId(data.apiId);
        if (data.apiHash && !apiHash) setApiHash(data.apiHash);
      })
      .catch(err => console.error('Config error:', err));
  }, []);

  const [chats, setChats] = useState<Chat[]>([]);
  const [selectedChat, setSelectedChat] = useState<Chat | null>(null);
  const [videos, setVideos] = useState<Video[]>([]);
  const [playingVideo, setPlayingVideo] = useState<Video | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (session) {
      setStep('logged_in');
      fetchChats();
    }
  }, [session]);

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      localStorage.setItem('tg_api_id', apiId);
      localStorage.setItem('tg_api_hash', apiHash);
      
      const res = await fetch('/api/auth/sendCode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, apiId, apiHash }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      
      setPhoneCodeHash(data.phoneCodeHash);
      setStep('code');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/auth/signIn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, phoneCodeHash, code, apiId, apiHash }),
      });
      const data = await res.json();
      
      if (data.error === 'SESSION_PASSWORD_NEEDED') {
        setStep('password');
        return;
      }
      if (data.error) throw new Error(data.error);
      
      localStorage.setItem('tg_session', data.sessionString);
      setSession(data.sessionString);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handlePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/auth/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, password, apiId, apiHash }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      
      localStorage.setItem('tg_session', data.sessionString);
      setSession(data.sessionString);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchChats = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/chats?session=${encodeURIComponent(session!)}&apiId=${apiId}&apiHash=${apiHash}`);
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      
      // Filter for groups/channels that are likely to have movies
      const movieChats = (data as Chat[]).filter(c => c.isGroup || c.isChannel);
      setChats(movieChats);
      
      // Auto-select "MKV Play [DUAL]" if it exists, otherwise wait for user
      const targetChat = movieChats.find(c => c.title.toLowerCase().includes('mkv play') || c.title.toLowerCase().includes('flix'));
      if (targetChat) {
        handleSelectChat(targetChat);
      }
    } catch (err: any) {
      setError(err.message);
      if (err.message.includes('AUTH_KEY_UNREGISTERED')) {
        handleLogout();
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSelectChat = async (chat: Chat) => {
    setSelectedChat(chat);
    setLoading(true);
    setVideos([]);
    try {
      const res = await fetch(`/api/videos?session=${encodeURIComponent(session!)}&apiId=${apiId}&apiHash=${apiHash}&chatId=${chat.id}`);
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setVideos(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('tg_session');
    setSession(null);
    setStep('phone');
    setChats([]);
    setSelectedChat(null);
    setVideos([]);
  };

  const filteredVideos = useMemo(() => {
    if (!searchQuery) return videos;
    const q = searchQuery.toLowerCase();
    return videos.filter(v => v.fileName.toLowerCase().includes(q) || v.text?.toLowerCase().includes(q));
  }, [videos, searchQuery]);

  if (playingVideo && selectedChat) {
    return (
      <div className="min-h-screen bg-black text-white flex flex-col font-sans overflow-hidden">
        <motion.header 
          initial={{ y: -50 }}
          animate={{ y: 0 }}
          className="p-4 bg-zinc-950/80 absolute top-0 left-0 right-0 z-50 flex items-center justify-between border-b border-zinc-800/50 backdrop-blur-xl"
        >
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setPlayingVideo(null)}
              className="p-2 hover:bg-white/10 rounded-full transition-colors flex items-center justify-center"
            >
              <ArrowLeft size={24} />
            </button>
            <div className="max-w-[200px] sm:max-w-md">
              <h1 className="text-sm sm:text-lg font-bold truncate">{playingVideo.fileName || 'Video Player'}</h1>
              <p className="text-[10px] text-zinc-400">
                {playingVideo.fileName?.toLowerCase().endsWith('.mkv') 
                  ? "Formato MKV - Se não rodar, use o botão ao lado ⮕" 
                  : selectedChat.title}
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            <a 
              href={`/api/stream?session=${encodeURIComponent(session!)}&apiId=${apiId}&apiHash=${apiHash}&chatId=${selectedChat.id}&messageId=${playingVideo.id}`}
              download={playingVideo.fileName}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-[10px] sm:text-xs font-bold rounded-lg transition-all flex items-center gap-2 shadow-lg shadow-indigo-500/20"
            >
              <Download size={14} />
              <span className="hidden sm:inline">BAIXAR / ABRIR NO VLC</span>
              <span className="sm:hidden">BAIXAR</span>
            </a>
          </div>
        </motion.header>
        <main className="flex-1 flex flex-col items-center justify-center relative bg-black">
          <video 
            controls 
            autoPlay 
            className="w-full h-full max-h-[85vh] object-contain shadow-2xl"
            src={`/api/stream?session=${encodeURIComponent(session!)}&apiId=${apiId}&apiHash=${apiHash}&chatId=${selectedChat.id}&messageId=${playingVideo.id}`}
          />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 font-sans selection:bg-indigo-500/30">
      {/* Dynamic Background */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none -z-10">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-indigo-900/10 blur-[120px] rounded-full" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-purple-900/10 blur-[120px] rounded-full" />
      </div>

      <header className="bg-zinc-950/50 backdrop-blur-xl border-b border-zinc-800/50 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-20 flex items-center justify-between">
          <motion.div 
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="flex items-center gap-3"
          >
            <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-500/20 ring-1 ring-indigo-400/20">
              <Film size={24} className="text-white" />
            </div>
            <div>
              <h1 className="text-xl font-black tracking-tight bg-gradient-to-r from-white to-zinc-400 bg-clip-text text-transparent">
                TELEGRAM FLIX
              </h1>
              <span className="text-[10px] font-bold text-zinc-500 tracking-widest uppercase">Streaming Personalizado</span>
            </div>
          </motion.div>

          <div className="flex items-center gap-4">
            {session && (
              <div className="hidden md:flex items-center relative group">
                <Search className="absolute left-3 text-zinc-500 group-focus-within:text-indigo-400 transition-colors" size={18} />
                <input 
                  type="text"
                  placeholder="Pesquisar no catálogo..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="bg-zinc-900/50 border border-zinc-800 rounded-full pl-10 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500/50 transition-all w-64"
                />
              </div>
            )}
            {session && (
              <button 
                onClick={handleLogout}
                className="p-2 text-zinc-400 hover:text-white hover:bg-white/5 rounded-full transition-all"
                title="Sair"
              >
                <LogOut size={20} />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <AnimatePresence mode="wait">
          {error && (
            <motion.div 
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="mb-6 p-4 bg-red-500/10 text-red-400 rounded-xl border border-red-500/20 text-sm flex items-center gap-3"
            >
              <Info size={18} />
              {error}
            </motion.div>
          )}
        </AnimatePresence>

        {!session ? (
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="max-w-md mx-auto bg-zinc-900/40 backdrop-blur-2xl p-10 rounded-3xl shadow-2xl border border-zinc-800/50 mt-12"
          >
            <div className="text-center mb-10">
              <div className="w-16 h-16 bg-gradient-to-br from-indigo-500 to-purple-600 text-white rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-xl shadow-indigo-500/20 transform -rotate-6">
                <LogIn size={32} />
              </div>
              <h2 className="text-3xl font-bold bg-gradient-to-b from-white to-zinc-400 bg-clip-text text-transparent">Bem-vindo</h2>
              <p className="text-zinc-500 mt-3 text-sm font-medium">
                Conecte sua conta do Telegram para começar a assistir.
              </p>
            </div>

            {step === 'phone' && (
              <form onSubmit={handleSendCode} className="space-y-5">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-zinc-500 uppercase tracking-wider mb-2">API ID</label>
                    <input 
                      type="text" 
                      required
                      value={apiId}
                      onChange={e => setApiId(e.target.value)}
                      className="w-full bg-zinc-950/50 px-4 py-3 rounded-xl border border-zinc-800 focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 outline-none transition-all text-sm"
                      placeholder="API ID"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-zinc-500 uppercase tracking-wider mb-2">API Hash</label>
                    <input 
                      type="text" 
                      required
                      value={apiHash}
                      onChange={e => setApiHash(e.target.value)}
                      className="w-full bg-zinc-950/50 px-4 py-3 rounded-xl border border-zinc-800 focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 outline-none transition-all text-sm"
                      placeholder="API Hash"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-zinc-500 uppercase tracking-wider mb-2">Telefone</label>
                  <input 
                    type="tel" 
                    required
                    value={phone}
                    onChange={e => setPhone(e.target.value)}
                    className="w-full bg-zinc-950/50 px-4 py-3 rounded-xl border border-zinc-800 focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 outline-none transition-all text-sm"
                    placeholder="+55 11 99999-9999"
                  />
                </div>
                <button 
                  disabled={loading}
                  className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-4 rounded-xl transition-all shadow-lg shadow-indigo-600/20 active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {loading ? 'Processando...' : (
                    <>
                      Enviar Código <ChevronRight size={18} />
                    </>
                  )}
                </button>
                <p className="text-[10px] text-zinc-600 text-center leading-relaxed">
                  Não tem API ID? Obtenha em <a href="https://my.telegram.org" target="_blank" rel="noreferrer" className="text-zinc-400 hover:text-white underline">my.telegram.org</a>. Seus dados são salvos apenas localmente.
                </p>
              </form>
            )}

            {step === 'code' && (
              <form onSubmit={handleSignIn} className="space-y-5">
                <div>
                  <label className="block text-xs font-bold text-zinc-500 uppercase tracking-wider mb-2">Código de Verificação</label>
                  <input 
                    type="text" 
                    required
                    value={code}
                    onChange={e => setCode(e.target.value)}
                    className="w-full bg-zinc-950/50 px-4 py-3 rounded-xl border border-zinc-800 focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 outline-none transition-all text-sm text-center text-2xl tracking-[0.5em] font-bold"
                    placeholder="00000"
                  />
                </div>
                <button 
                  disabled={loading}
                  className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-4 rounded-xl transition-all shadow-lg shadow-indigo-600/20 active:scale-95 disabled:opacity-50"
                >
                  {loading ? 'Verificando...' : 'Confirmar Acesso'}
                </button>
                <button 
                  type="button"
                  onClick={() => setStep('phone')}
                  className="w-full text-xs text-zinc-500 hover:text-white transition-colors"
                >
                  Usar outro número
                </button>
              </form>
            )}

            {step === 'password' && (
              <form onSubmit={handlePassword} className="space-y-5">
                <div>
                  <label className="block text-xs font-bold text-zinc-500 uppercase tracking-wider mb-2">Senha Cloud</label>
                  <input 
                    type="password" 
                    required
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    className="w-full bg-zinc-950/50 px-4 py-3 rounded-xl border border-zinc-800 focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 outline-none transition-all text-sm"
                    placeholder="Sua senha de 2 etapas"
                  />
                </div>
                <button 
                  disabled={loading}
                  className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-4 rounded-xl transition-all shadow-lg shadow-indigo-600/20 active:scale-95 disabled:opacity-50"
                >
                  {loading ? 'Verificando...' : 'Acessar Catálogo'}
                </button>
              </form>
            )}
          </motion.div>
        ) : (
          <div className="flex flex-col md:flex-row gap-8">
            {/* Sidebar / Chat Selector */}
            <aside className="w-full md:w-80 shrink-0 space-y-6">
              <div className="bg-zinc-900/50 backdrop-blur-xl border border-zinc-800/50 rounded-2xl overflow-hidden shadow-xl">
                <div className="p-4 border-b border-zinc-800 bg-zinc-800/30 flex items-center justify-between">
                  <h3 className="text-xs font-black uppercase tracking-widest text-zinc-400">Suas Origens</h3>
                  <MessageCircle size={14} className="text-zinc-600" />
                </div>
                <div className="max-h-[60vh] overflow-y-auto p-2 space-y-1 custom-scrollbar">
                  {loading && chats.length === 0 ? (
                    <div className="py-20 flex flex-col items-center justify-center opacity-40 italic text-xs">
                      Gerando lista...
                    </div>
                  ) : chats.length === 0 ? (
                    <div className="p-4 text-center text-xs text-zinc-600">
                      Nenhum grupo com mídia encontrado.
                    </div>
                  ) : (
                    chats.map(chat => (
                      <button 
                        key={chat.id}
                        onClick={() => handleSelectChat(chat)}
                        className={`w-full text-left px-3 py-3 rounded-xl transition-all flex items-center gap-3 group/item ${selectedChat?.id === chat.id ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' : 'hover:bg-white/5 text-zinc-400 hover:text-white'}`}
                      >
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${selectedChat?.id === chat.id ? 'bg-white/20' : 'bg-zinc-800 group-hover/item:bg-zinc-700'}`}>
                          <Film size={14} />
                        </div>
                        <span className="text-sm font-semibold truncate">{chat.title}</span>
                      </button>
                    ))
                  )}
                </div>
              </div>

              {/* Stats/Tips */}
              <div className="bg-gradient-to-br from-indigo-600/10 to-purple-600/10 border border-indigo-500/20 p-5 rounded-2xl">
                <h4 className="text-sm font-bold text-indigo-400 mb-2 flex items-center gap-2">
                  <Star size={14} /> Dica Pro
                </h4>
                <p className="text-xs text-zinc-500 leading-relaxed font-medium">
                  Para os melhores resultados, certifique-se que o nome do arquivo contenha o título e o ano originais.
                </p>
              </div>
            </aside>

            {/* Content Area */}
            <div className="flex-1 min-w-0">
              <div className="mb-8 flex items-end justify-between gap-4">
                <div>
                  <h2 className="text-3xl font-black text-white tracking-tight">
                    {selectedChat ? selectedChat.title : 'Selecione uma Origem'}
                  </h2>
                  <p className="text-zinc-500 text-sm mt-1 font-medium">
                    {loading ? 'Atualizando acervo...' : `${filteredVideos.length} títulos encontrados nesta origem`}
                  </p>
                </div>
                
                {selectedChat && (
                  <div className="md:hidden">
                    <button className="bg-zinc-800 p-2 rounded-lg text-zinc-400">
                      <Search size={20} />
                    </button>
                  </div>
                )}
              </div>

              {loading && videos.length === 0 ? (
                <div className="h-[60vh] flex flex-col items-center justify-center text-zinc-600">
                  <motion.div 
                    animate={{ rotate: 360 }}
                    transition={{ repeat: Infinity, duration: 2, ease: "linear" }}
                    className="w-12 h-12 border-4 border-indigo-500/20 border-t-indigo-500 rounded-full mb-4"
                  />
                  <p className="text-sm font-bold tracking-widest uppercase">Catalogando Títulos...</p>
                </div>
              ) : filteredVideos.length === 0 ? (
                <div className="h-[60vh] flex flex-col items-center justify-center bg-zinc-900/20 rounded-3xl border-2 border-dashed border-zinc-800/50">
                  <Film size={64} className="text-zinc-800 mb-6" />
                  <p className="text-lg font-bold text-zinc-500 uppercase tracking-widest">Nenhum Título Disponível</p>
                  <p className="text-sm text-zinc-600 mt-2">Tente mudar a busca ou selecionar outra origem.</p>
                </div>
              ) : (
                <motion.div 
                  layout
                  className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-6"
                >
                  {filteredVideos.map(video => (
                    <VideoCard key={video.id} video={video} onPlay={() => setPlayingVideo(video)} />
                  ))}
                </motion.div>
              )}
            </div>
          </div>
        )}
      </main>

      <footer className="mt-20 border-t border-zinc-800/50 py-10 px-6 opacity-30">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-2">
            <Film size={18} />
            <span className="text-sm font-black tracking-tighter">TELEGRAM FLIX</span>
          </div>
          <p className="text-xs font-medium">Desenvolvido para sua experiência cinematográfica privada.</p>
          <div className="flex gap-4">
            <div className="w-2 h-2 rounded-full bg-green-500 shadow-lg shadow-green-500/40" />
            <span className="text-[10px] font-bold uppercase tracking-widest">Servidor Online</span>
          </div>
        </div>
      </footer>

      {/* Custom Styles */}
      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #27272a;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #3f3f46;
        }
      `}</style>
    </div>
  );
}
