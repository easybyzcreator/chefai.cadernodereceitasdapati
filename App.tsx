
import React, { useState, useEffect, useRef } from 'react';
import { AppView, Profile, Recipe, Comment } from './types';
import { LOGO_URL, CATEGORIES, DEFAULT_PROFILE_IMAGE, DEFAULT_RECIPE_IMAGE } from './constants';
import { gemini } from './services/geminiService';
import { db } from './services/firebase';
import { collection, onSnapshot, doc, setDoc, updateDoc, deleteDoc, query, orderBy, addDoc } from 'firebase/firestore';

const FOOTER_LOGO_URL = "https://i.ibb.co/Xf0T4snH/patitour-2026-01-27-T112542-860.png";
const WHATSAPP_GROUP_URL = "https://chat.whatsapp.com/HOJsnIu7bk1BIrp6k9MMLI?mode=gi_t";

const compressImage = (base64: string, maxWidth = 800): Promise<string> => {
  return new Promise((resolve) => {
    const img = new Image();
    img.src = base64;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      let width = img.width;
      let height = img.height;
      if (width > maxWidth) {
        height *= maxWidth / width;
        width = maxWidth;
      }
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', 0.7));
    };
  });
};

const App: React.FC = () => {
  const [view, setView] = useState<AppView>(AppView.LOGIN);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [activeProfile, setActiveProfile] = useState<Profile | null>(null);
  const [editingProfile, setEditingProfile] = useState<Profile | null>(null);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [search, setSearch] = useState('');
  const [tempSearch, setTempSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [isCategoriesOpen, setIsCategoriesOpen] = useState(false);
  const [showBirthdays, setShowBirthdays] = useState(false);
  
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [loginError, setLoginError] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [newProfileName, setNewProfileName] = useState('');
  const [newProfilePhoto, setNewProfilePhoto] = useState('');
  const [newProfileBirth, setNewProfileBirth] = useState('');
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null);
  const [isAiLoading, setIsAiLoading] = useState(false);

  const [activeTimer, setActiveTimer] = useState<{ seconds: number; label: string } | null>(null);
  const timerInterval = useRef<number | null>(null);

  useEffect(() => {
    const storedKey = localStorage.getItem('gemini_api_key');
    if (storedKey) {
      setView(AppView.PROFILE_SELECT);
    }
  }, []);

  useEffect(() => {
    const qProfiles = query(collection(db, "profiles"), orderBy("name"));
    const unsubProfiles = onSnapshot(qProfiles, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Profile));
      setProfiles(data);
    });

    const qRecipes = query(collection(db, "recipes"), orderBy("createdAt", "desc"));
    const unsubRecipes = onSnapshot(qRecipes, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Recipe));
      setRecipes(data);
    });

    return () => {
      unsubProfiles();
      unsubRecipes();
    };
  }, []);

  useEffect(() => {
    if (activeTimer && activeTimer.seconds > 0) {
      timerInterval.current = window.setInterval(() => {
        setActiveTimer(prev => prev ? { ...prev, seconds: prev.seconds - 1 } : null);
      }, 1000);
    } else if (activeTimer && activeTimer.seconds === 0) {
      if (timerInterval.current) clearInterval(timerInterval.current);
      alert(`⏱️ Tempo esgotado para: ${activeTimer.label}!`);
      setActiveTimer(null);
    }
    return () => { if (timerInterval.current) clearInterval(timerInterval.current); };
  }, [activeTimer]);

  const handleApiKeySubmit = async () => {
    const key = apiKeyInput.trim();
    if (!key) return;
    
    setIsValidating(true);
    setLoginError(false);
    
    const isValid = await gemini.validateKey(key);
    
    if (isValid) {
      localStorage.setItem('gemini_api_key', key);
      setView(AppView.PROFILE_SELECT);
    } else {
      setLoginError(true);
    }
    setIsValidating(false);
  };

  const handleSaveProfile = async () => {
    if (!newProfileName) return;
    const profileData = {
      name: newProfileName,
      photoUrl: newProfilePhoto || DEFAULT_PROFILE_IMAGE,
      birthDate: newProfileBirth
    };
    try {
      if (editingProfile) {
        await updateDoc(doc(db, "profiles", editingProfile.id), profileData);
        if (activeProfile?.id === editingProfile.id) {
          setActiveProfile({ id: editingProfile.id, ...profileData });
        }
      } else {
        await addDoc(collection(db, "profiles"), profileData);
      }
    } catch (e) {
      console.error("Erro ao salvar perfil:", e);
      alert("Erro ao salvar perfil.");
    }
    setView(AppView.PROFILE_SELECT);
    setEditingProfile(null);
    setNewProfileName('');
    setNewProfilePhoto('');
    setNewProfileBirth('');
  };

  const handleEditProfileClick = (p: Profile) => {
    setEditingProfile(p);
    setNewProfileName(p.name);
    setNewProfilePhoto(p.photoUrl);
    setNewProfileBirth(p.birthDate);
    setView(AppView.PROFILE_EDIT);
  };

  const handleDeleteProfile = async (profileId: string) => {
    if (window.confirm('Deseja realmente excluir este perfil da família? Todas as receitas enviadas por ele continuarão salvas.')) {
      try {
        await deleteDoc(doc(db, "profiles", profileId));
        if (activeProfile?.id === profileId) setActiveProfile(null);
      } catch (e) {
        alert("Erro ao excluir perfil.");
      }
    }
  };

  const handleProfilePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = async () => {
        const compressed = await compressImage(reader.result as string, 300);
        setNewProfilePhoto(compressed);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleWhatsAppShare = (recipeTitle: string) => {
    const message = encodeURIComponent(`Olha a receita nova que acabei de postar no nosso caderno: ${recipeTitle}! Confere lá no chef.ai 🍳`);
    window.open(`https://api.whatsapp.com/send?text=${message}`, '_blank');
  };

  const saveRecipe = async (recipeData: Partial<Recipe>) => {
    try {
      if (editingRecipe) {
        await updateDoc(doc(db, "recipes", editingRecipe.id), recipeData);
      } else {
        const newRecipeData = {
          createdAt: Date.now(),
          authorId: activeProfile?.id || 'anonymous',
          authorName: recipeData.authorName || activeProfile?.name || 'Visitante',
          title: recipeData.title || 'Sem título',
          category: (recipeData.category as any) || 'outros',
          ingredients: recipeData.ingredients || '',
          instructions: recipeData.instructions || '',
          tips: recipeData.tips || '',
          source: recipeData.source || '',
          externalLink: recipeData.externalLink || '',
          imageUrl: recipeData.imageUrl || DEFAULT_RECIPE_IMAGE,
          favoritedBy: [],
          comments: [],
        };
        await addDoc(collection(db, "recipes"), newRecipeData);
        if (window.confirm("Receita guardada! Deseja compartilhar agora no WhatsApp da família?")) {
          handleWhatsAppShare(newRecipeData.title);
        }
      }
    } catch (e) {
      alert("Erro ao salvar receita.");
    }
    setEditingRecipe(null);
    setView(AppView.HOME);
  };

  const toggleFavorite = async (recipeId: string) => {
    if (!activeProfile) return;
    const recipe = recipes.find(r => r.id === recipeId);
    if (recipe) {
      const favoritedBy = recipe.favoritedBy || [];
      const newFavoritedBy = favoritedBy.includes(activeProfile.id)
        ? favoritedBy.filter(id => id !== activeProfile.id)
        : [...favoritedBy, activeProfile.id];
      await updateDoc(doc(db, "recipes", recipeId), { favoritedBy: newFavoritedBy });
    }
  };

  const addComment = async (recipeId: string, text: string) => {
    if (!text.trim() || !activeProfile) return;
    const recipe = recipes.find(r => r.id === recipeId);
    if (recipe) {
      const newComment: Comment = {
        id: Date.now().toString(),
        authorName: activeProfile.name,
        text,
        createdAt: Date.now(),
      };
      await updateDoc(doc(db, "recipes", recipeId), { 
        comments: [...(recipe.comments || []), newComment] 
      });
    }
  };

  const deleteRecipe = async (id: string) => {
    if (window.confirm('Tem certeza que deseja excluir esta receita preciosa?')) {
      await deleteDoc(doc(db, "recipes", id));
      setView(AppView.HOME);
    }
  };

  const getBirthdayProfiles = () => {
    const currentMonth = new Date().getMonth() + 1;
    return profiles.filter(p => {
      if (!p.birthDate) return false;
      const month = parseInt(p.birthDate.split('-')[1]);
      return month === currentMonth;
    });
  };

  const birthdayProfiles = getBirthdayProfiles();

  const Footer = () => (
    <footer className="w-full pt-16 pb-12 flex flex-col items-center justify-center bg-white border-t border-gray-100">
      <span className="text-[10px] uppercase tracking-[0.4em] text-gray-400 font-bold mb-4">Desenvolvido por</span>
      <a href="https://easybyzcreatorpersonalapps.vercel.app/" target="_blank" rel="noopener noreferrer" className="block">
        <img src={FOOTER_LOGO_URL} alt="Easy Byz" className="w-28 h-auto grayscale opacity-40 hover:grayscale-0 hover:opacity-100 active:scale-95 transition-all duration-700 cursor-pointer" />
      </a>
    </footer>
  );

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const renderContent = () => {
    if (view === AppView.LOGIN) {
      return (
        <div className="min-h-[90vh] bg-white flex flex-col items-center justify-center p-6 fade-in">
          <img src={LOGO_URL} alt="Logo" className="w-44 h-44 rounded-full border-4 border-pati-orange mb-8 shadow-xl object-cover" />
          <h1 className="text-4xl font-cursive mb-6 text-center text-pati-orange">Caderno de receitas da Pati</h1>
          <div className="w-full max-w-sm space-y-8 bg-white p-8 rounded-3xl shadow-2xl border border-gray-50">
            <div className="text-center space-y-3">
              <h2 className="text-xl font-bold text-gray-800">Bem-vinda à cozinha digital! 🍳</h2>
              <p className="text-gray-500 text-xs leading-relaxed px-2">Para habilitar a Inteligência Artificial e todas as funções especiais, insira sua Chave API do Google Gemini.</p>
            </div>
            <div className="space-y-4">
              <div className="relative group">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl transition-transform group-focus-within:scale-110">🔑</span>
                <input 
                  type="password" 
                  placeholder="Cole sua Chave API aqui..." 
                  className={`w-full py-4 pl-12 pr-4 rounded-2xl text-gray-800 outline-none border-2 transition-all text-sm shadow-inner ${loginError ? 'border-red-400 bg-red-50 animate-shake' : 'border-gray-100 focus:border-pati-orange bg-gray-50'}`}
                  value={apiKeyInput}
                  onChange={(e) => { setApiKeyInput(e.target.value); setLoginError(false); }}
                  onKeyDown={(e) => e.key === 'Enter' && handleApiKeySubmit()}
                />
              </div>
              <button 
                onClick={handleApiKeySubmit} 
                disabled={isValidating || !apiKeyInput.trim()}
                className="w-full py-4 bg-pati-orange text-white font-bold rounded-2xl shadow-lg hover:bg-orange-600 active:scale-95 transition-all uppercase tracking-wider disabled:opacity-50 disabled:active:scale-100 flex items-center justify-center gap-2"
              >
                {isValidating ? (
                  <>
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                    <span>Validando Acesso...</span>
                  </>
                ) : 'Ativar Meu Caderno'}
              </button>
              <div className="text-center pt-2">
                <a 
                  href="https://aistudio.google.com/app/apikey" 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-pati-orange text-xs font-bold hover:underline bg-orange-50 px-4 py-2 rounded-full transition-colors hover:bg-orange-100"
                >
                  <span>📍</span> Não tem uma chave? Clique aqui para obter grátis
                </a>
              </div>
            </div>
            {loginError && (
              <div className="p-4 bg-red-50 rounded-xl border border-red-100 flex items-center gap-3 text-red-500">
                <span className="text-xl">⚠️</span>
                <p className="text-[11px] font-bold leading-tight">Chave API inválida. Verifique se copiou corretamente ou se a chave está ativa no Google AI Studio.</p>
              </div>
            )}
          </div>
        </div>
      );
    }

    if (view === AppView.PROFILE_SELECT) {
      return (
        <div className="min-h-screen bg-white p-6 flex flex-col items-center text-center fade-in">
          <img src={LOGO_URL} alt="Logo" className="w-32 h-32 rounded-full border-4 border-pati-orange mb-8 shadow-xl object-cover" />
          <p className="text-gray-600 italic font-medium leading-relaxed max-w-md mb-12 px-4">
            "Nosso caderno de receitas virou app! Agora a gente compartilha segredos de cozinha e deixa tudo guardado aqui. Vamos cozinhar juntas?"
          </p>
          <h2 className="text-3xl font-cursive text-gray-800 mb-12">Quem está cozinhando hoje?</h2>
          <div className="grid grid-cols-2 gap-10 w-full max-w-md">
            {profiles.map(p => (
              <div key={p.id} className="relative group">
                <button onClick={() => { setActiveProfile(p); setView(AppView.HOME); }} className="flex flex-col items-center w-full">
                  <img src={p.photoUrl || DEFAULT_PROFILE_IMAGE} className="w-28 h-28 rounded-full border-2 border-gray-100 group-hover:border-pati-orange shadow-md object-cover mb-3 transition-all transform group-hover:scale-105" />
                  <span className="font-semibold text-gray-700">{p.name}</span>
                </button>
                <div className="absolute top-0 right-0 flex flex-col gap-2">
                  <button onClick={(e) => { e.stopPropagation(); handleEditProfileClick(p); }} className="bg-white shadow-md border border-gray-100 p-2 rounded-full text-xs hover:text-pati-orange transition-colors">✏️</button>
                  <button onClick={(e) => { e.stopPropagation(); handleDeleteProfile(p.id); }} className="bg-white shadow-md border border-gray-100 p-2 rounded-full text-xs hover:text-red-500 transition-colors">🗑️</button>
                </div>
              </div>
            ))}
            <button onClick={() => { setEditingProfile(null); setNewProfileName(''); setNewProfilePhoto(''); setNewProfileBirth(''); setView(AppView.PROFILE_CREATE); }} className="flex flex-col items-center group">
              <div className="w-28 h-28 rounded-full bg-white border-2 border-dashed border-gray-200 flex items-center justify-center group-hover:border-pati-orange transition-all mb-3 shadow-sm">
                <svg className="w-12 h-12 text-gray-200 group-hover:text-pati-orange transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
                </svg>
              </div>
              <span className="font-bold text-gray-300 group-hover:text-pati-orange transition-colors">Novo Perfil</span>
            </button>
          </div>
        </div>
      );
    }

    if (view === AppView.PROFILE_CREATE || view === AppView.PROFILE_EDIT) {
      return (
        <div className="min-h-screen bg-white p-6 flex flex-col fade-in">
          <button onClick={() => setView(AppView.PROFILE_SELECT)} className="text-pati-orange mb-6 flex items-center gap-2 font-bold">← Voltar</button>
          <div className="bg-white p-6 rounded-2xl shadow-md space-y-6 border border-gray-100 max-w-md mx-auto w-full">
            <h2 className="text-2xl font-bold text-center text-gray-800">{editingProfile ? 'Editar Perfil' : 'Criar Perfil'}</h2>
            <div className="flex flex-col items-center mb-4">
               <div className="w-24 h-24 rounded-full bg-gray-100 border-2 border-dashed border-gray-300 overflow-hidden mb-2 flex items-center justify-center relative">
                  <img src={newProfilePhoto || DEFAULT_PROFILE_IMAGE} className="w-full h-full object-cover" />
                  <input type="file" accept="image/*" className="absolute inset-0 opacity-0 cursor-pointer" onChange={handleProfilePhotoUpload} />
               </div>
               <p className="text-xs text-pati-orange font-bold uppercase">Toque para carregar foto</p>
            </div>
            <input type="text" placeholder="Nome Completo" className="w-full p-4 border-2 border-gray-100 rounded-xl outline-none focus:border-pati-orange" value={newProfileName} onChange={e => setNewProfileName(e.target.value)} />
            <input type="date" className="w-full p-4 border-2 border-gray-100 rounded-xl outline-none focus:border-pati-orange" value={newProfileBirth} onChange={e => setNewProfileBirth(e.target.value)} />
            <button onClick={handleSaveProfile} className="w-full py-4 bg-pati-orange text-white rounded-xl font-bold">{editingProfile ? 'Salvar Alterações' : 'Criar Perfil'}</button>
          </div>
        </div>
      );
    }

    const filteredRecipes = recipes.filter(r => {
      const searchLower = search.toLowerCase();
      const matchesSearch = r.title.toLowerCase().includes(searchLower) || r.ingredients.toLowerCase().includes(searchLower) || r.authorName.toLowerCase().includes(searchLower);
      const matchesCategory = categoryFilter === 'all' || r.category === categoryFilter;
      const matchesFavorites = categoryFilter === 'favoritos' ? (r.favoritedBy?.includes(activeProfile?.id || '')) : true;
      return matchesSearch && (categoryFilter === 'favoritos' ? (r.favoritedBy?.includes(activeProfile?.id || '')) : matchesCategory);
    });

    return (
      <div className="min-h-screen bg-white">
        {activeTimer && (
          <div className="fixed top-0 left-0 w-full bg-pati-orange text-white p-3 z-[60] flex justify-between items-center shadow-lg animate-bounce">
            <span className="font-bold flex items-center gap-2">⏱️ Timer: {activeTimer.label} - {formatTime(activeTimer.seconds)}</span>
            <button onClick={() => setActiveTimer(null)} className="bg-white/20 p-1 px-3 rounded-lg text-xs font-bold">PARAR</button>
          </div>
        )}
        <header className="bg-white p-4 shadow-md sticky top-0 z-40 flex flex-col border-b border-gray-100">
          <div className="flex justify-between items-center mb-3">
            <div className="flex items-center gap-3 cursor-pointer" onClick={() => { setView(AppView.HOME); setShowBirthdays(false); }}>
              <img src={LOGO_URL} alt="Logo" className="w-10 h-10 rounded-full border-2 border-pati-orange" />
              <h1 className="text-lg font-cursive text-pati-orange leading-tight">Caderno de receitas da Pati</h1>
            </div>
            <div className="flex items-center gap-3">
              <button onClick={() => setView(AppView.AI_TOOLS)} className="p-2 text-2xl" title="IA Culinária">🪄</button>
              <img src={activeProfile?.photoUrl || DEFAULT_PROFILE_IMAGE} className="w-10 h-10 rounded-full border-2 border-pati-orange cursor-pointer object-cover shadow-sm" onClick={() => setView(AppView.PROFILE_SELECT)} />
            </div>
          </div>
          {view === AppView.HOME && (
            <div className="flex gap-2">
              <input type="text" placeholder="Buscar..." className="flex-1 p-2 px-4 rounded-xl border border-gray-100 shadow-sm focus:ring-1 focus:ring-pati-orange outline-none bg-gray-50 text-sm" value={tempSearch} onChange={e => setTempSearch(e.target.value)} />
              <button onClick={() => setSearch(tempSearch)} className="bg-pati-orange text-white px-4 rounded-xl font-bold text-xs uppercase shadow-sm">Buscar</button>
            </div>
          )}
        </header>

        <div className="p-4 max-w-6xl mx-auto flex flex-col md:flex-row gap-6">
          {view === AppView.HOME && (
            <aside className="w-full md:w-64 space-y-2">
              <div className="bg-white p-2 rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <button onClick={() => { setCategoryFilter('favoritos'); setIsCategoriesOpen(false); setShowBirthdays(false); }} className={`w-full text-left px-4 py-3 rounded-xl font-bold flex items-center gap-2 mb-2 transition-all ${categoryFilter === 'favoritos' && !showBirthdays ? 'bg-red-50 text-red-500 shadow-sm' : 'text-gray-600 hover:bg-red-50'}`}>❤️ Favoritas da {activeProfile?.name}</button>
                <button onClick={() => { setCategoryFilter('all'); setIsCategoriesOpen(false); setShowBirthdays(false); }} className={`w-full text-left px-4 py-3 rounded-xl font-bold mb-2 transition-all ${categoryFilter === 'all' && !showBirthdays ? 'bg-pati-orange text-white shadow-md' : 'text-gray-600 hover:bg-orange-50'}`}>🍽️ Todas</button>
                
                {/* Botão de Aniversariantes */}
                <button 
                  onClick={() => { setShowBirthdays(!showBirthdays); setIsCategoriesOpen(false); }} 
                  className={`w-full text-left px-4 py-3 rounded-xl font-bold flex items-center justify-between mb-2 transition-all ${showBirthdays ? 'bg-blue-50 text-blue-600 shadow-sm' : 'text-gray-600 hover:bg-blue-50'}`}
                >
                  <span className="flex items-center gap-2">🎈 Aniversariantes</span>
                  {birthdayProfiles.length > 0 && <span className="bg-blue-500 text-white text-[10px] px-2 py-0.5 rounded-full">{birthdayProfiles.length}</span>}
                </button>

                <button 
                   onClick={() => setIsCategoriesOpen(!isCategoriesOpen)} 
                   className={`w-full text-left px-4 py-3 rounded-xl font-bold flex items-center justify-between transition-all ${isCategoriesOpen ? 'bg-gray-100 text-gray-800' : 'text-gray-600 hover:bg-orange-50'}`}
                >
                  <span className="flex items-center gap-2">📂 Categorias</span>
                  <span className={`transition-transform duration-300 ${isCategoriesOpen ? 'rotate-180' : ''}`}>▼</span>
                </button>

                <div className={`transition-all duration-300 overflow-hidden ${isCategoriesOpen ? 'max-h-[500px] mt-2 opacity-100' : 'max-h-0 opacity-0'}`}>
                  {CATEGORIES.map(cat => (
                    <button key={cat.id} onClick={() => { setCategoryFilter(cat.id); setIsCategoriesOpen(false); setShowBirthdays(false); }} className={`w-full text-left px-4 py-2 ml-2 rounded-xl font-semibold text-sm flex items-center gap-2 transition-all ${categoryFilter === cat.id ? 'text-pati-orange bg-orange-50' : 'text-gray-500 hover:bg-orange-50'}`}>{cat.icon} {cat.label}</button>
                  ))}
                </div>
              </div>
              <a href={WHATSAPP_GROUP_URL} target="_blank" rel="noopener noreferrer" className="w-full text-left px-4 py-4 rounded-xl font-bold text-green-600 bg-green-50 flex items-center justify-center gap-2 mt-4 shadow-sm hover:bg-green-100 transition-colors">
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 448 512"><path d="M380.9 97.1C339 55.1 283.2 32 223.9 32c-122.4 0-222 99.6-222 222 0 39.1 10.2 77.3 29.6 111L0 480l117.7-30.9c32.4 17.7 68.9 27 106.1 27h.1c122.3 0 224.1-99.6 224.1-222 0-59.3-25.2-115-67.1-157zm-157 341.6c-33.2 0-65.7-8.9-94-25.7l-6.7-4-69.8 18.3L72 359.2l-4.4-7c-18.5-29.4-28.2-63.3-28.2-98.2 0-101.7 82.8-184.5 184.6-184.5 49.3 0 95.6 19.2 130.4 54.1 34.8 34.9 56.2 81.2 56.1 130.5 0 101.8-84.9 184.6-186.6 184.6zm101.2-138.2c-5.5-2.8-32.8-16.2-37.9-18-5.1-1.9-8.8-2.8-12.5 2.8-3.7 5.6-14.3 18-17.6 21.8-3.2 3.7-6.5 4.2-12 1.4-5.5-2.8-23.4-8.6-44.6-27.6-16.5-14.7-27.6-32.8-30.8-38.4-3.2-5.6-.3-8.6 2.5-11.4 2.5-2.5 5.5-6.5 8.3-9.8 2.8-3.2 3.7-5.5 5.5-9.2 1.9-3.7.9-7-.5-9.8-1.4-2.8-12.5-30.1-17.1-41.2-4.5-10.8-9.1-9.3-12.5-9.5-3.2-.2-6.9-.2-10.6-.2-3.7 0-9.7 1.4-14.8 6.9-5.1 5.6-19.4 19-19.4 46.3 0 27.3 19.9 53.7 22.6 57.4 2.8 3.7 39.1 59.7 94.8 83.8 13.2 5.8 23.5 9.2 31.5 11.8 13.3 4.2 25.4 3.6 35 2.2 10.7-1.6 32.8-13.4 37.4-26.4 4.6-13 4.6-24.1 3.2-26.4-1.3-2.5-5-3.9-10.5-6.6z"/></svg>
                Grupo da Família
              </a>
            </aside>
          )}

          <main className="flex-1 min-w-0">
            {view === AppView.HOME && showBirthdays && (
              <div className="bg-white rounded-3xl p-8 border border-blue-100 shadow-sm fade-in mb-8">
                <div className="flex items-center gap-3 mb-6">
                  <span className="text-4xl animate-bounce">🎂</span>
                  <h2 className="text-2xl font-cursive text-blue-600">Aniversariantes do Mês</h2>
                </div>
                {birthdayProfiles.length === 0 ? (
                  <p className="text-gray-400 italic">Ninguém soprando velinhas este mês...</p>
                ) : (
                  <div className="flex flex-wrap gap-6">
                    {birthdayProfiles.map(p => {
                       const birthDay = p.birthDate.split('-')[2];
                       return (
                        <div key={p.id} className="flex flex-col items-center bg-blue-50/50 p-4 rounded-2xl border border-blue-100 min-w-[120px]">
                          <img src={p.photoUrl || DEFAULT_PROFILE_IMAGE} className="w-16 h-16 rounded-full border-2 border-white shadow-sm object-cover mb-2" />
                          <span className="font-bold text-gray-800 text-sm">{p.name.split(' ')[0]}</span>
                          <span className="text-[10px] text-blue-500 font-bold uppercase">Dia {birthDay}</span>
                        </div>
                       )
                    })}
                  </div>
                )}
              </div>
            )}

            {view === AppView.HOME && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {filteredRecipes.length === 0 ? (
                    <div className="col-span-full text-center py-24 text-gray-400">Poxa, nenhuma receita aqui! Cozinhe algo novo!</div>
                ) : (
                  filteredRecipes.map(recipe => {
                    const author = profiles.find(p => p.id === recipe.authorId);
                    const isFavoritedByMe = recipe.favoritedBy?.includes(activeProfile?.id || '');
                    return (
                      <div key={recipe.id} className="bg-white rounded-2xl overflow-hidden shadow-sm hover:shadow-xl border border-gray-100 cursor-pointer transition-all flex flex-col group" onClick={() => { setEditingRecipe(recipe); setView(AppView.RECIPE_DETAIL); }}>
                        <div className="relative h-44 overflow-hidden">
                          <img src={recipe.imageUrl || DEFAULT_RECIPE_IMAGE} className="w-full h-full object-cover transition-transform group-hover:scale-110" />
                          <div className="absolute top-2 right-2 flex flex-col gap-2">
                            <button onClick={(e) => { e.stopPropagation(); toggleFavorite(recipe.id); }} className={`w-10 h-10 rounded-full bg-white/90 shadow-md flex items-center justify-center text-xl transition-transform hover:scale-110 ${isFavoritedByMe ? 'opacity-100' : 'opacity-60 hover:opacity-100'}`}>{isFavoritedByMe ? '❤️' : '🤍'}</button>
                            {recipe.externalLink && (
                              <div className="w-10 h-10 rounded-full bg-blue-500 shadow-md flex items-center justify-center text-white text-xs transition-transform hover:scale-110" title="Possui link externo">🔗</div>
                            )}
                          </div>
                        </div>
                        <div className="p-4 flex-1">
                          <h3 className="font-bold text-gray-800 text-lg mb-3 leading-tight group-hover:text-pati-orange transition-colors">{recipe.title}</h3>
                          {recipe.source && <p className="text-[10px] text-orange-400 font-bold italic mb-2">Origem: {recipe.source}</p>}
                          <div className="flex items-center gap-2 mt-auto border-t border-gray-50 pt-3">
                            <img src={author?.photoUrl || DEFAULT_PROFILE_IMAGE} className="w-6 h-6 rounded-full object-cover border border-gray-200" />
                            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">DE: {recipe.authorName}</p>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
            {view === AppView.RECIPE_DETAIL && editingRecipe && (
              <RecipeDetailView recipe={editingRecipe} activeProfile={activeProfile} onBack={() => setView(AppView.HOME)} onEdit={() => setView(AppView.RECIPE_EDIT)} onDelete={() => deleteRecipe(editingRecipe.id)} onToggleFavorite={() => toggleFavorite(editingRecipe.id)} onAddComment={(t: string) => addComment(editingRecipe.id, t)} onStartTimer={(s: number, l: string) => setActiveTimer({ seconds: s, label: l })} onWhatsAppShare={() => handleWhatsAppShare(editingRecipe.title)} />
            )}
            {(view === AppView.RECIPE_EDIT || view === AppView.AI_TOOLS) && (
              <RecipeForm recipe={editingRecipe || undefined} activeProfile={activeProfile} onSave={saveRecipe} onCancel={() => setView(AppView.HOME)} isAiLoading={isAiLoading} setIsAiLoading={setIsAiLoading} />
            )}
          </main>
        </div>
        {view === AppView.HOME && (
          <button onClick={() => { setEditingRecipe(null); setView(AppView.RECIPE_EDIT); }} className="fixed bottom-8 right-8 w-16 h-16 bg-pati-orange text-white text-3xl rounded-full shadow-2xl flex items-center justify-center z-50 hover:scale-110 active:scale-95 transition-all">+</button>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <div className="flex-grow">{renderContent()}</div>
      <Footer />
    </div>
  );
};

const RecipeDetailView = ({ recipe, activeProfile, onBack, onEdit, onDelete, onToggleFavorite, onAddComment, onStartTimer, onWhatsAppShare }: any) => {
  const [portionFactor, setPortionFactor] = useState(1);
  const [adjustedIngredients, setAdjustedIngredients] = useState(recipe.ingredients);
  const [isAdjusting, setIsAdjusting] = useState(false);
  const [commentText, setCommentText] = useState('');
  
  const handleAdjust = async (val: number) => {
    setPortionFactor(val);
    setIsAdjusting(true);
    try {
      const adjusted = await gemini.adjustPortions(recipe.ingredients, val);
      setAdjustedIngredients(adjusted);
    } catch (err) { alert("Erro ao ajustar porções."); } finally { setIsAdjusting(false); }
  };
  
  const timerLabels = (recipe.instructions.match(/\d+\s*(minutos|min|horas|h)/gi) || []);
  const isFavoritedByMe = recipe.favoritedBy?.includes(activeProfile?.id || '');

  return (
    <div className="bg-white rounded-3xl p-6 shadow-xl max-w-3xl mx-auto border border-gray-100 space-y-8 animate-in fade-in duration-500">
      <div className="flex justify-between items-center">
        <button onClick={onBack} className="text-pati-orange font-bold flex items-center gap-2">← Voltar</button>
        <div className="flex gap-4 items-center">
          <button onClick={onWhatsAppShare} className="text-green-500"><svg className="w-6 h-6" fill="currentColor" viewBox="0 0 448 512"><path d="M380.9 97.1C339 55.1 283.2 32 223.9 32c-122.4 0-222 99.6-222 222 0 39.1 10.2 77.3 29.6 111L0 480l117.7-30.9c32.4 17.7 68.9 27 106.1 27h.1c122.3 0 224.1-99.6 224.1-222 0-59.3-25.2-115-67.1-157zm-157 341.6c-33.2 0-65.7-8.9-94-25.7l-6.7-4-69.8 18.3L72 359.2l-4.4-7c-18.5-29.4-28.2-63.3-28.2-98.2 0-101.7 82.8-184.5 184.6-184.5 49.3 0 95.6 19.2 130.4 54.1 34.8 34.9 56.2 81.2 56.1 130.5 0 101.8-84.9 184.6-186.6 184.6zm101.2-138.2c-5.5-2.8-32.8-16.2-37.9-18-5.1-1.9-8.8-2.8-12.5 2.8-3.7 5.6-14.3 18-17.6 21.8-3.2 3.7-6.5 4.2-12 1.4-5.5-2.8-23.4-8.6-44.6-27.6-16.5-14.7-27.6-32.8-30.8-38.4-3.2-5.6-.3-8.6 2.5-11.4 2.5-2.5 5.5-6.5 8.3-9.8 2.8-3.2 3.7-5.5 5.5-9.2 1.9-3.7.9-7-.5-9.8-1.4-2.8-12.5-30.1-17.1-41.2-4.5-10.8-9.1-9.3-12.5-9.5-3.2-.2-6.9-.2-10.6-.2-3.7 0-9.7 1.4-14.8 6.9-5.1 5.6-19.4 19-19.4 46.3 0 27.3 19.9 53.7 22.6 57.4 2.8 3.7 39.1 59.7 94.8 83.8 13.2 5.8 23.5 9.2 31.5 11.8 13.3 4.2 25.4 3.6 35 2.2 10.7-1.6 32.8-13.4 37.4-26.4 4.6-13 4.6-24.1 3.2-26.4-1.3-2.5-5-3.9-10.5-6.6z"/></svg></button>
          <button onClick={onToggleFavorite} className="text-2xl transition-transform active:scale-125">{isFavoritedByMe ? '❤️' : '🤍'}</button>
          <button onClick={onEdit} className="text-xl">✏️</button>
          <button onClick={onDelete} className="text-xl text-red-400">🗑️</button>
        </div>
      </div>
      <div className="relative group overflow-hidden rounded-3xl shadow-lg">
        <img src={recipe.imageUrl || DEFAULT_RECIPE_IMAGE} className="w-full h-80 object-cover transition-transform duration-700 group-hover:scale-105" />
        <button onClick={onEdit} className="absolute bottom-4 right-4 bg-white/90 backdrop-blur-sm text-pati-orange px-6 py-3 rounded-full font-bold text-xs shadow-xl opacity-0 group-hover:opacity-100 transition-all active:scale-95">Alterar Imagem da Receita</button>
      </div>
      <div>
        <h2 className="text-4xl font-cursive text-gray-800 mb-2">{recipe.title}</h2>
        {recipe.source && <p className="text-sm text-orange-400 font-bold italic mb-3">Origem: {recipe.source}</p>}
        <div className="flex flex-wrap gap-2 items-center">
          <span className="bg-orange-100 text-pati-orange text-[10px] font-bold uppercase px-3 py-1 rounded-full">{CATEGORIES.find(c => c.id === recipe.category)?.label}</span>
          {recipe.externalLink && (
            <a href={recipe.externalLink} target="_blank" className="bg-blue-100 text-blue-600 text-[10px] font-bold uppercase px-3 py-1 rounded-full flex items-center gap-1 hover:bg-blue-200 transition-colors">
              🔗 Ver Link Original
            </a>
          )}
        </div>
      </div>

      <div className="bg-orange-50 p-6 rounded-2xl border border-orange-100">
        <div className="flex justify-between items-center mb-4">
          <h4 className="font-bold text-pati-orange text-sm uppercase tracking-[0.2em]">🥘 Ajustar Porções</h4>
          <div className="flex items-center gap-3">
            <button onClick={() => handleAdjust(Math.max(0.5, portionFactor - 0.5))} className="w-8 h-8 rounded-full bg-white text-pati-orange shadow flex items-center justify-center font-bold transition-transform active:scale-90">-</button>
            <span className="font-bold text-sm">{portionFactor}x</span>
            <button onClick={() => handleAdjust(portionFactor + 0.5)} className="w-8 h-8 rounded-full bg-white text-pati-orange shadow flex items-center justify-center font-bold transition-transform active:scale-90">+</button>
          </div>
        </div>
        <div className={`text-gray-700 whitespace-pre-wrap leading-relaxed text-sm ${isAdjusting ? 'opacity-30' : ''}`}>{adjustedIngredients}</div>
      </div>

      <div className="space-y-6">
        <div className="space-y-4">
          <h4 className="font-bold text-gray-400 text-sm uppercase tracking-widest">🔥 Modo de Preparo</h4>
          <p className="text-gray-700 whitespace-pre-wrap leading-loose text-sm">{recipe.instructions}</p>
        </div>

        {recipe.tips && (
          <div className="p-6 bg-yellow-50 rounded-2xl border border-yellow-100 space-y-2 fade-in">
            <h4 className="font-bold text-yellow-700 text-xs uppercase tracking-[0.2em] flex items-center gap-2">💡 Dica da {recipe.authorName}</h4>
            <p className="text-yellow-800 text-sm italic leading-relaxed">{recipe.tips}</p>
          </div>
        )}

        {timerLabels.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-2">
            {timerLabels.map((l: string, i: number) => (
              <button key={i} onClick={() => {
                const num = parseInt(l);
                const isHours = l.toLowerCase().includes('h');
                onStartTimer(isHours ? num * 3600 : num * 60, l);
              }} className="bg-blue-50 text-blue-600 px-4 py-2 rounded-full text-xs font-bold border border-blue-100 shadow-sm transition-all hover:bg-blue-100 hover:scale-105 active:scale-95">⏱️ Iniciar Timer {l}</button>
            ))}
          </div>
        )}
      </div>

      <div className="pt-8 border-t border-gray-100">
        <h4 className="font-bold text-gray-400 text-sm uppercase tracking-widest mb-4">💬 Comentários</h4>
        <div className="space-y-4 mb-6">{(recipe.comments || []).map((c: any) => (
          <div key={c.id} className="bg-gray-50 p-4 rounded-2xl border border-gray-100 fade-in">
            <p className="text-xs font-bold text-pati-orange mb-1">{c.authorName}</p>
            <p className="text-sm text-gray-700">{c.text}</p>
          </div>
        ))}</div>
        <div className="flex gap-2">
          <input type="text" placeholder="Escreva algo..." className="flex-1 p-3 border-2 border-gray-50 rounded-xl text-sm outline-none focus:border-pati-orange transition-all" value={commentText} onChange={e => setCommentText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (onAddComment(commentText), setCommentText(''))} />
          <button onClick={() => { onAddComment(commentText); setCommentText(''); }} className="bg-pati-orange text-white px-6 rounded-xl font-bold text-xs uppercase shadow-sm transition-all active:scale-95">Enviar</button>
        </div>
      </div>
    </div>
  );
};

const RecipeForm = ({ recipe, activeProfile, onSave, onCancel, isAiLoading, setIsAiLoading }: any) => {
  const [step, setStep] = useState(recipe ? 'form' : 'options');
  const initialData = recipe || { 
    title: '', 
    category: 'outros' as any, 
    ingredients: '', 
    instructions: '', 
    tips: '', 
    source: '', 
    authorName: activeProfile?.name || '' 
  };
  const [formData, setFormData] = useState<Partial<Recipe>>(initialData);
  const [videoUrl, setVideoUrl] = useState('');
  const [suggestionInput, setSuggestionInput] = useState('');

  const handleSimpleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = async () => {
        const compressed = await compressImage(reader.result as string, 800);
        setFormData(prev => ({ ...prev, imageUrl: compressed }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsAiLoading(true);
    const reader = new FileReader();
    reader.onloadend = async () => {
      const compressed = await compressImage(reader.result as string, 800);
      try {
        const result = await gemini.transcribeImage(compressed.split(',')[1]);
        setFormData(prev => ({ ...prev, ...result, imageUrl: compressed }));
        setStep('form');
      } catch (err) { 
        alert('Erro na transcrição por IA. Tente manualmente.'); 
        setFormData(prev => ({ ...prev, imageUrl: compressed }));
        setStep('form');
      } finally { setIsAiLoading(false); }
    };
    reader.readAsDataURL(file);
  };

  const handleVideoTranscribe = async () => {
    if (!videoUrl) return;
    setIsAiLoading(true);
    try {
      const result = await gemini.transcribeVideoLink(videoUrl);
      setFormData(prev => ({ ...prev, ...result, externalLink: videoUrl }));
      setStep('form');
    } catch (err) { 
      alert('IA falhou no vídeo, link salvo.'); 
      setFormData(prev => ({ ...prev, externalLink: videoUrl }));
      setStep('form');
    } finally { setIsAiLoading(false); }
  };

  const handleSuggestion = async () => {
    if (!suggestionInput) return;
    setIsAiLoading(true);
    try {
      const result = await gemini.getRecipeSuggestions(suggestionInput);
      setFormData(prev => ({ ...prev, ...result }));
      setStep('form');
    } catch (err) { alert('IA falhou.'); } finally { setIsAiLoading(false); }
  };

  if (step === 'options') {
    return (
      <div className="bg-white rounded-3xl p-8 shadow-lg max-w-lg mx-auto space-y-6 border border-gray-100 fade-in">
        <h2 className="text-2xl font-bold text-gray-800">Nova Receita</h2>
        <div className="space-y-4">
          <label className="block p-8 border-2 border-dashed border-orange-200 rounded-3xl cursor-pointer hover:bg-orange-50 text-center transition-all">
            <div className="text-4xl mb-2">📷</div>
            <span className="text-gray-600 font-medium">Foto/Scanner</span>
            <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
          </label>
          <div className="p-8 border-2 border-dashed border-orange-200 rounded-3xl space-y-4">
            <div className="flex items-center gap-2"><span className="text-2xl text-red-500">▶️</span><span className="text-gray-600 font-medium">Link Externo</span></div>
            <input type="text" placeholder="Link do vídeo ou post..." className="w-full p-3 border rounded-xl text-sm outline-none focus:border-pati-orange" value={videoUrl} onChange={e => setVideoUrl(e.target.value)} />
            <div className="flex gap-2">
              <button onClick={handleVideoTranscribe} className="flex-1 py-3 bg-orange-300 text-white rounded-xl font-bold text-sm transition-all active:scale-95">IA Extrair</button>
              <button onClick={() => { setFormData({...formData, externalLink: videoUrl}); setStep('form'); }} className="flex-1 py-3 bg-gray-50 text-gray-400 rounded-xl font-bold text-sm transition-all active:scale-95">Só Link</button>
            </div>
          </div>
          <button onClick={() => setStep('form')} className="w-full p-8 border-2 border-dashed border-orange-200 rounded-3xl hover:bg-orange-50 text-center flex flex-col items-center transition-all active:scale-95"><div className="text-4xl mb-2 text-pati-orange">🖋️</div><span className="text-gray-600 font-medium">Digitar Receita</span></button>
          <div className="p-8 border-2 border-dashed border-orange-200 rounded-3xl space-y-4 text-center">
            <div className="text-4xl mb-2">🍜</div><span className="text-gray-600 font-medium">O que cozinhar?</span>
            <input type="text" placeholder="O que tem na geladeira?" className="w-full p-2 border rounded-lg text-xs outline-none focus:border-pati-orange" value={suggestionInput} onChange={e => setSuggestionInput(e.target.value)} />
            <button onClick={handleSuggestion} className="w-full py-2 bg-pati-orange text-white text-xs rounded-lg font-bold transition-all active:scale-95">Sugestão IA</button>
          </div>
        </div>
        <button onClick={onCancel} className="w-full py-4 text-gray-400 font-bold hover:text-gray-600">Cancelar</button>
        {isAiLoading && <div className="fixed inset-0 bg-white/80 flex items-center justify-center z-[100] font-cursive text-2xl text-pati-orange animate-pulse">A IA está preparando...</div>}
      </div>
    );
  }

  return (
    <div className="bg-white rounded-3xl p-8 shadow-lg space-y-6 border border-gray-100 max-w-3xl mx-auto fade-in">
      <h2 className="text-2xl font-bold text-gray-800">{recipe ? 'Editar' : 'Nova'} Receita</h2>
      
      <div className="space-y-2">
        <label className="text-xs font-bold text-gray-400 uppercase tracking-widest">Imagem da Receita</label>
        <div className="relative group h-48 rounded-2xl overflow-hidden bg-gray-50 border border-gray-100">
          <img src={formData.imageUrl || DEFAULT_RECIPE_IMAGE} className="w-full h-full object-cover" />
          <label className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer text-white font-bold text-xs uppercase tracking-widest">
            Alterar Foto
            <input type="file" accept="image/*" className="hidden" onChange={handleSimpleImageUpload} />
          </label>
        </div>
      </div>

      <div className="space-y-4">
        <input type="text" placeholder="Título da Receita" className="w-full p-4 border rounded-xl outline-none focus:border-pati-orange" value={formData.title} onChange={e => setFormData({ ...formData, title: e.target.value })} />
        <select className="w-full p-4 border rounded-xl outline-none focus:border-pati-orange bg-white" value={formData.category} onChange={e => setFormData({ ...formData, category: e.target.value as any })}>
          {CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.icon} {c.label}</option>)}
        </select>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <input type="text" placeholder="Nome do autor (ex: Seu nome)" className="w-full p-4 border rounded-xl outline-none focus:border-pati-orange" value={formData.authorName} onChange={e => setFormData({ ...formData, authorName: e.target.value })} />
          <input type="text" placeholder="Origem (ex: Da Vovó, Inventada...)" className="w-full p-4 border rounded-xl outline-none focus:border-pati-orange" value={formData.source} onChange={e => setFormData({ ...formData, source: e.target.value })} />
        </div>
        <textarea placeholder="Dicas da receita (ex: 'O segredo é deixar a massa descansar 20 min')" className="w-full p-4 border rounded-xl h-24 outline-none focus:border-pati-orange resize-none" value={formData.tips} onChange={e => setFormData({ ...formData, tips: e.target.value })} />
        <textarea placeholder="Ingredientes (ex: 2 ovos, 1 xícara de farinha...)" className="w-full p-4 border rounded-xl h-40 outline-none focus:border-pati-orange resize-none" value={formData.ingredients} onChange={e => setFormData({ ...formData, ingredients: e.target.value })} />
        <textarea placeholder="Modo de Preparo (ex: 1. Bata tudo no liquidificador...)" className="w-full p-4 border rounded-xl h-60 outline-none focus:border-pati-orange resize-none" value={formData.instructions} onChange={e => setFormData({ ...formData, instructions: e.target.value })} />
        
        <div className="flex flex-col gap-4 pt-4">
          <div className="flex gap-4">
            <button onClick={recipe ? onCancel : () => setStep('options')} className="flex-1 py-4 border-2 border-gray-100 rounded-2xl font-bold text-gray-400 transition-all hover:bg-gray-50">Voltar</button>
            <button onClick={() => onSave(formData)} className="flex-[2] py-4 bg-pati-orange text-white rounded-2xl font-bold shadow-lg transition-all hover:bg-orange-600">Salvar no Meu Caderno</button>
          </div>
          
          {suggestionInput && !recipe && (
             <button onClick={handleSuggestion} className="w-full py-4 border-2 border-pati-orange text-pati-orange rounded-2xl font-bold transition-all hover:bg-orange-50 flex items-center justify-center gap-2">
               🔄 Não gostou? Gerar Outra Opção
             </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default App;
