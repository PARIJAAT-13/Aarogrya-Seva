import React, { useState, useEffect } from 'react';
import {
  BookOpen,
  Search,
  Plus,
  Edit2,
  Trash2,
  ShieldCheck,
  X,
  RefreshCw,
  ArrowLeft,
  ArrowRight,
  Info,
  BookmarkCheck,
  BookmarkPlus,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { KnowledgeBaseArticle } from '../../types';
import { normalizeAppLanguage, UI_COPY } from '../../utils/uiText';
import {
  getSavedArticles,
  saveArticleOffline,
  removeSavedArticle,
} from '../../utils/offlineStore';
import { SpeakButton } from '../../components/SpeakGuide';

type FriendlyCategory = 'All Topics' | 'Common Illnesses' | 'Prevention' | 'Nutrition';

const CATEGORY_MAP: Record<FriendlyCategory, string[]> = {
  'All Topics': [],
  'Common Illnesses': ['Chronic Conditions', 'Infectious Diseases'],
  Prevention: ['Preventive Care', 'Maternal & Child Health', 'First Aid'],
  Nutrition: ['Nutrition & Sanitation'],
};

export const HealthcareKnowledgeBasePage: React.FC = () => {
  const { user, selectedLanguage, isOnline } = useAuth();
  const appLang = normalizeAppLanguage(selectedLanguage);
  const disclaimerText = UI_COPY[appLang].disclaimer;
  const isAdmin = user?.role === 'admin';

  const [articles, setArticles] = useState<KnowledgeBaseArticle[]>([]);
  const [savedIds, setSavedIds] = useState<Set<number>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<FriendlyCategory>('All Topics');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [readingArticle, setReadingArticle] = useState<KnowledgeBaseArticle | null>(null);
  const [translatedGuide, setTranslatedGuide] = useState<{ lang: string; text: string; status: string } | null>(null);
  const [isTranslatingGuide, setIsTranslatingGuide] = useState(false);

  // Admin modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingArticle, setEditingArticle] = useState<KnowledgeBaseArticle | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    title_en: '',
    title_hi: '',
    title_te: '',
    category: 'Chronic Conditions',
    tags: '',
    summary_en: '',
    summary_hi: '',
    summary_te: '',
    content_en: '',
    content_hi: '',
    content_te: '',
    reference_source: 'Ministry of Health and Family Welfare (MoHFW)',
  });

  const categories: FriendlyCategory[] = [
    'All Topics',
    'Common Illnesses',
    'Prevention',
    'Nutrition',
  ];

  const loadSavedOfflineState = async () => {
    const saved = await getSavedArticles();
    setSavedIds(new Set(saved.map((s) => s.id)));
  };

  useEffect(() => {
    fetchArticles();
  }, [searchQuery, isOnline]);

  const fetchArticles = async () => {
    try {
      setLoading(true);
      setError(null);
      await loadSavedOfflineState();
      if (!isOnline) {
        const offlineList = await getSavedArticles();
        setArticles(
          offlineList.map((a) => ({
            id: a.id,
            title_en: a.title_en,
            title_hi: a.title_hi || null,
            title_te: a.title_te || null,
            category: a.category,
            content_en: a.content_en,
            content_hi: a.content_hi || null,
            content_te: a.content_te || null,
            reference_source: 'Saved Offline on Device',
            is_verified: true,
            created_at: a.saved_at,
            updated_at: a.saved_at,
          }))
        );
        return;
      }
      const params: Record<string, any> = {};
      if (searchQuery.trim()) params.query = searchQuery.trim();
      const data = await api.listKnowledgeBase(params);
      setArticles(data || []);
    } catch (err: any) {
      setError(err?.message || 'Could not load health information guides.');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleSaveOffline = async (art: KnowledgeBaseArticle) => {
    if (savedIds.has(art.id)) {
      await removeSavedArticle(art.id);
    } else {
      await saveArticleOffline({
        id: art.id,
        title_en: art.title_en,
        title_hi: art.title_hi || undefined,
        title_te: art.title_te || undefined,
        category: art.category,
        content_en: art.content_en,
        content_hi: art.content_hi || undefined,
        content_te: art.content_te || undefined,
      });
    }
    await loadSavedOfflineState();
  };

  const filteredArticles = articles.filter((art) => {
    if (selectedCategory === 'All Topics') return true;
    const mapped = CATEGORY_MAP[selectedCategory];
    return mapped.includes(art.category);
  });

  const handleOpenCreate = () => {
    setEditingArticle(null);
    setFormData({
      title_en: '',
      title_hi: '',
      title_te: '',
      category: 'Chronic Conditions',
      tags: '',
      summary_en: '',
      summary_hi: '',
      summary_te: '',
      content_en: '',
      content_hi: '',
      content_te: '',
      reference_source: 'Ministry of Health and Family Welfare (MoHFW)',
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (article: KnowledgeBaseArticle) => {
    setEditingArticle(article);
    setFormData({
      title_en: article.title_en,
      title_hi: article.title_hi || '',
      title_te: article.title_te || '',
      category: article.category,
      tags: article.tags || '',
      summary_en: article.summary_en || '',
      summary_hi: article.summary_hi || '',
      summary_te: article.summary_te || '',
      content_en: article.content_en,
      content_hi: article.content_hi || '',
      content_te: article.content_te || '',
      reference_source: article.reference_source,
    });
    setIsModalOpen(true);
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Delete this health guide?')) return;
    try {
      await api.deleteKnowledgeBaseArticle(id);
      fetchArticles();
    } catch (err: any) {
      alert(err?.message || 'Failed to delete guide');
    }
  };

  const handleSaveArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title_en.trim() || !formData.content_en.trim()) {
      alert('English title and content are required.');
      return;
    }

    try {
      setSubmitting(true);
      if (editingArticle) {
        await api.updateKnowledgeBaseArticle(editingArticle.id, formData);
      } else {
        await api.createKnowledgeBaseArticle(formData);
      }
      setIsModalOpen(false);
      fetchArticles();
    } catch (err: any) {
      alert(err?.message || 'Failed to save health guide');
    } finally {
      setSubmitting(false);
    }
  };

  // Dedicated Clean Article Reading View
  if (readingArticle) {
    const hasNativeStored =
      appLang === 'English' ||
      (appLang === 'Hindi' && Boolean(readingArticle.content_hi)) ||
      (appLang === 'Telugu' && Boolean(readingArticle.content_te));

    const title =
      appLang === 'Hindi' && readingArticle.title_hi
        ? readingArticle.title_hi
        : appLang === 'Telugu' && readingArticle.title_te
        ? readingArticle.title_te
        : readingArticle.title_en;

    const rawContent =
      appLang === 'Hindi' && readingArticle.content_hi
        ? readingArticle.content_hi
        : appLang === 'Telugu' && readingArticle.content_te
        ? readingArticle.content_te
        : readingArticle.content_en;

    const showingTranslated =
      translatedGuide && translatedGuide.lang === appLang && translatedGuide.status !== 'Translation Unavailable';
    const displayContent = showingTranslated ? translatedGuide.text : rawContent;

    const handleTranslateGuide = async () => {
      if (!isOnline) {
        setTranslatedGuide({
          lang: appLang,
          text: rawContent,
          status: 'Translation Unavailable',
        });
        return;
      }
      setIsTranslatingGuide(true);
      try {
        const res = await api.translateMedicalText({
          text: `${readingArticle.title_en}\n\n${readingArticle.content_en}`,
          target_language: appLang,
          source_language: 'English',
        });
        setTranslatedGuide({
          lang: appLang,
          text: res.translated_text,
          status: res.status || 'Completed',
        });
      } catch {
        setTranslatedGuide({
          lang: appLang,
          text: rawContent,
          status: 'Translation Unavailable',
        });
      } finally {
        setIsTranslatingGuide(false);
      }
    };

    return (
      <div className="space-y-6 max-w-3xl mx-auto">
        <button
          type="button"
          onClick={() => {
            setReadingArticle(null);
            setTranslatedGuide(null);
          }}
          className="min-h-12 inline-flex items-center gap-2 px-4 py-2 text-base font-semibold text-[#004526] bg-white hover:bg-[#EAF3E9] border border-[#C0C9BF] rounded-xl cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          <span>Back to Health Information</span>
        </button>

        <article className="bg-white border border-[#C0C9BF] rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="space-y-3 pb-5 border-b border-[#C0C9BF]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3.5 py-1 rounded-full text-sm font-semibold bg-[#EAF3E9] text-[#09522F] border border-[#C0C9BF] inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>Trusted Guide</span>
              </span>
              <span className="px-3.5 py-1 rounded-full text-sm font-medium bg-[#F8FAF4] text-[#47524B] border border-[#C0C9BF]">
                {readingArticle.category}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-heading text-[#18201B] leading-snug">
              {title}
            </h1>

            {!hasNativeStored && !showingTranslated && (
              <div className="rounded-xl bg-[#FFEDE6] border border-[#FDAB84] p-3 text-sm text-[#542105] flex flex-wrap items-center justify-between gap-2">
                <span>
                  {translatedGuide?.status === 'Translation Unavailable'
                    ? `Live translation to ${appLang} is currently unavailable. Showing original English guide.`
                    : `Stored guide is in English. Tap below to translate into ${appLang}.`}
                </span>
                {isOnline && (
                  <button
                    type="button"
                    onClick={handleTranslateGuide}
                    disabled={isTranslatingGuide}
                    className="min-h-12 px-4 py-1.5 rounded-xl bg-[#C85A32] hover:bg-[#B04A24] text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {isTranslatingGuide ? 'Translating...' : `Translate to ${appLang}`}
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-2">
              <SpeakButton
                text={`${title}. ${displayContent}`}
                language={showingTranslated || hasNativeStored ? appLang : 'English'}
                label="Listen to Guide"
              />
              <button
                type="button"
                onClick={() => handleToggleSaveOffline(readingArticle)}
                className={`min-h-12 px-4 py-2 rounded-xl border text-base font-semibold inline-flex items-center gap-2 cursor-pointer ${
                  savedIds.has(readingArticle.id)
                    ? 'bg-[#EAF3E9] text-[#09522F] border-[#004526]'
                    : 'bg-[#F8FAF4] text-[#18201B] border-[#C0C9BF] hover:bg-[#EAF3E9]'
                }`}
              >
                {savedIds.has(readingArticle.id) ? (
                  <>
                    <BookmarkCheck className="w-4 h-4" aria-hidden="true" />
                    <span>Saved Offline (Remove)</span>
                  </>
                ) : (
                  <>
                    <BookmarkPlus className="w-4 h-4 text-[#004526]" aria-hidden="true" />
                    <span>Save for Offline Reading</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="text-lg leading-[1.8] text-[#18201B] whitespace-pre-wrap">
            {displayContent}
          </div>

          <div className="pt-5 border-t border-[#C0C9BF] space-y-4">
            <p className="text-sm text-[#47524B]">
              Source: <strong>{readingArticle.reference_source}</strong>
            </p>
            <div className="p-4 bg-[#FFEDE6] border border-[#FDAB84] rounded-2xl flex items-start gap-3 text-base text-[#542105]">
              <Info className="w-5 h-5 text-[#703719] shrink-0 mt-0.5" aria-hidden="true" />
              <span>{disclaimerText}</span>
            </div>
          </div>
        </article>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-heading text-[#18201B]">
            Health Information
          </h1>
          <p className="text-base text-[#47524B]">
            Simple, trusted health guides written for everyday understanding.
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={handleOpenCreate}
            className="min-h-12 inline-flex items-center gap-2 px-5 py-2.5 bg-[#004526] hover:bg-[#1B5E3A] text-white text-base font-semibold rounded-xl cursor-pointer shrink-0"
          >
            <Plus className="w-5 h-5" aria-hidden="true" />
            <span>Add Guide</span>
          </button>
        )}
      </header>

      {/* Search & Category Pills */}
      <section className="bg-white border border-[#C0C9BF] rounded-2xl p-5 space-y-4">
        <div className="relative">
          <Search className="w-5 h-5 text-[#47524B] absolute left-4 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <label htmlFor="health-info-search" className="sr-only">
            Search health information topics
          </label>
          <input
            id="health-info-search"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search health topics (for example: blood pressure, sugar, nutrition)..."
            className="w-full min-h-12 pl-12 pr-4 py-3 text-base bg-[#F8FAF4] border border-[#C0C9BF] rounded-xl text-[#18201B]"
          />
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Health guide categories">
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                aria-pressed={active}
                className={`min-h-12 px-4 py-2 rounded-full text-base font-semibold border cursor-pointer ${
                  active
                    ? 'bg-[#004526] text-white border-[#004526]'
                    : 'bg-[#F8FAF4] text-[#18201B] border-[#C0C9BF] hover:bg-[#EAF3E9]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </section>

      {error && (
        <div role="alert" className="p-4 bg-[#FFDAD6] border border-[#BA1A1A] rounded-2xl text-base text-[#18201B]">
          {error}
        </div>
      )}

      {/* Readable Article Cards */}
      {loading ? (
        <div className="py-12 text-center text-base text-[#47524B] flex flex-col items-center gap-2">
          <RefreshCw className="w-6 h-6 animate-spin text-[#004526]" aria-hidden="true" />
          <span>Loading health guides...</span>
        </div>
      ) : filteredArticles.length === 0 ? (
        <div className="bg-white border border-[#C0C9BF] rounded-2xl p-8 text-center space-y-2">
          <BookOpen className="w-8 h-8 mx-auto text-[#004526]" aria-hidden="true" />
          <p className="text-lg font-heading text-[#18201B]">No health guides matched your search</p>
          <p className="text-base text-[#47524B]">Try another word or tap &ldquo;All Topics&rdquo;.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredArticles.map((article) => {
            const title =
              appLang === 'Hindi' && article.title_hi
                ? article.title_hi
                : appLang === 'Telugu' && article.title_te
                ? article.title_te
                : article.title_en;

            const summary =
              appLang === 'Hindi' && article.summary_hi
                ? article.summary_hi
                : appLang === 'Telugu' && article.summary_te
                ? article.summary_te
                : article.summary_en || article.content_en.slice(0, 150) + '...';

            return (
              <article
                key={article.id}
                className="bg-white border border-[#C0C9BF] rounded-2xl p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="px-3 py-0.5 rounded-full text-sm font-medium bg-[#F8FAF4] text-[#47524B] border border-[#C0C9BF]">
                      {article.category}
                    </span>
                    <span className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full text-sm font-semibold bg-[#EAF3E9] text-[#09522F] border border-[#C0C9BF]">
                      <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                      <span>Verified</span>
                    </span>
                  </div>

                  <h2 className="text-xl font-heading text-[#18201B] leading-snug">
                    {title}
                  </h2>

                  <p className="text-base text-[#47524B] leading-relaxed line-clamp-3">
                    {summary}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#C0C9BF]/70 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setReadingArticle(article)}
                    className="min-h-12 inline-flex items-center gap-2 px-4 py-2 text-base font-semibold text-white bg-[#004526] hover:bg-[#1B5E3A] rounded-xl cursor-pointer"
                  >
                    <span>Read Guide</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleSaveOffline(article)}
                    aria-label={savedIds.has(article.id) ? 'Remove from offline storage' : 'Save guide for offline reading'}
                    className={`min-h-12 px-3 py-2 rounded-xl border text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                      savedIds.has(article.id)
                        ? 'bg-[#EAF3E9] text-[#09522F] border-[#004526]'
                        : 'bg-[#F8FAF4] text-[#18201B] border-[#C0C9BF] hover:bg-[#EAF3E9]'
                    }`}
                  >
                    {savedIds.has(article.id) ? (
                      <>
                        <BookmarkCheck className="w-4 h-4" aria-hidden="true" />
                        <span>Saved</span>
                      </>
                    ) : (
                      <>
                        <BookmarkPlus className="w-4 h-4 text-[#004526]" aria-hidden="true" />
                        <span>Offline</span>
                      </>
                    )}
                  </button>

                  {isAdmin && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(article)}
                        className="min-h-12 px-3 inline-flex items-center gap-1 text-sm font-medium text-[#18201B] bg-[#F8FAF4] hover:bg-[#EAF3E9] border border-[#C0C9BF] rounded-xl cursor-pointer"
                      >
                        <Edit2 className="w-4 h-4" aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(article.id)}
                        className="min-h-12 px-3 inline-flex items-center gap-1 text-sm font-medium text-[#BA1A1A] bg-white hover:bg-[#FFDAD6] border border-[#C0C9BF] rounded-xl cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Admin Create/Edit Modal */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#18201B]/50"
        >
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto border border-[#C0C9BF] p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#C0C9BF]">
              <h2 className="text-xl font-heading text-[#18201B]">
                {editingArticle ? 'Edit Health Guide' : 'Add Health Guide'}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="min-h-12 px-3 inline-flex items-center gap-1.5 text-base font-medium border border-[#C0C9BF] rounded-xl hover:bg-[#EAF3E9] cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
                <span>Close</span>
              </button>
            </div>

            <form onSubmit={handleSaveArticle} className="space-y-4 text-base">
              <div>
                <label className="block font-semibold text-[#18201B] mb-1">Title (English) *</label>
                <input
                  type="text"
                  required
                  value={formData.title_en}
                  onChange={(e) => setFormData({ ...formData, title_en: e.target.value })}
                  className="w-full min-h-12 px-3.5 py-2 border border-[#C0C9BF] rounded-xl bg-[#F8FAF4]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#18201B] mb-1">Title (Hindi)</label>
                  <input
                    type="text"
                    value={formData.title_hi}
                    onChange={(e) => setFormData({ ...formData, title_hi: e.target.value })}
                    className="w-full min-h-12 px-3.5 py-2 border border-[#C0C9BF] rounded-xl bg-[#F8FAF4]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#18201B] mb-1">Title (Telugu)</label>
                  <input
                    type="text"
                    value={formData.title_te}
                    onChange={(e) => setFormData({ ...formData, title_te: e.target.value })}
                    className="w-full min-h-12 px-3.5 py-2 border border-[#C0C9BF] rounded-xl bg-[#F8FAF4]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#18201B] mb-1">Category</label>
                <select
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  className="w-full min-h-12 px-3.5 py-2 border border-[#C0C9BF] rounded-xl bg-[#F8FAF4]"
                >
                  <option value="Chronic Conditions">Chronic Conditions</option>
                  <option value="Infectious Diseases">Infectious Diseases</option>
                  <option value="Preventive Care">Preventive Care</option>
                  <option value="Maternal & Child Health">Maternal &amp; Child Health</option>
                  <option value="Nutrition & Sanitation">Nutrition &amp; Sanitation</option>
                  <option value="First Aid">First Aid</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#18201B] mb-1">Guide Content (English) *</label>
                <textarea
                  required
                  rows={4}
                  value={formData.content_en}
                  onChange={(e) => setFormData({ ...formData, content_en: e.target.value })}
                  className="w-full p-3.5 border border-[#C0C9BF] rounded-xl bg-[#F8FAF4]"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="min-h-12 px-4 py-2 border border-[#C0C9BF] rounded-xl font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-12 px-5 py-2 bg-[#004526] hover:bg-[#1B5E3A] text-white font-semibold rounded-xl cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : editingArticle ? 'Save Changes' : 'Publish Guide'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
