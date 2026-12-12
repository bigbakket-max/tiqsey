import React, { useState, useEffect } from "react";
import {
  Calendar,
  Clock,
  User,
  Heart,
  Bookmark,
  Share2,
  ChevronLeft,
  ChevronRight,
  Search,
  MessageSquare,
  Send,
  ArrowRight,
  BookOpen,
  Sparkles,
  Compass,
  Check,
  Star,
  Ticket,
  MapPin,
  Lightbulb,
  UtensilsCrossed,
  Gem,
  LayoutGrid,
  ShieldCheck,
  Lock,
  Tag
} from "lucide-react";
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import { motion, AnimatePresence } from "motion/react";
import { POPULAR_ATTRACTIONS } from "../data/mockData";
import { Attraction } from "../types";
import { useBlog } from '../contexts/BlogContext';
import { useSettings } from '../contexts/SettingsContext';
import { buildBookingPortalUrl } from '../utils/appConfig';

// Blog Post Interface
export interface BlogPost {
  id: string;
  title: string;
  excerpt: string;
  content: string[];
  imageUrl: string;
  category: "Travel Tips" | "Destination Guides" | "Food & Culture" | "Hidden Gems";
  author: {
    name: string;
    avatarUrl: string;
    role: string;
  };
  publishedAt: string;
  readTime: string;
  city: string; // Used to cross-reference real POPULAR_ATTRACTIONS
  tags: string[];
  slug?: string;
  status?: 'Published' | 'Draft' | 'Scheduled';
}

interface BlogPageProps {
  onBackToHome: () => void;
  onViewAttraction: (id: string) => void;
}

export default function BlogPage({ onBackToHome, onViewAttraction }: BlogPageProps) {
  const { posts } = useBlog();
  const { t } = useSettings();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const getRequestedPostParam = (): string | null => {
    try {
      const searchParams = new URLSearchParams(window.location.search);
      const postFromSearch = searchParams.get("post") || searchParams.get("postId") || searchParams.get("id");
      if (postFromSearch) return postFromSearch;

      const hash = window.location.hash || "";
      if (hash.includes("?")) {
        const hashParams = new URLSearchParams(hash.split("?")[1]);
        const postFromHash = hashParams.get("post") || hashParams.get("postId") || hashParams.get("id");
        if (postFromHash) return postFromHash;
      }

      const pathMatch = window.location.pathname.match(/^\/blog\/([^/?#]+)/i);
      if (pathMatch?.[1]) return decodeURIComponent(pathMatch[1]);

      const hashPath = hash.replace(/^#\/?/, "").split("?")[0];
      const hashMatch = hashPath.match(/^blog\/([^/?#]+)/i);
      if (hashMatch?.[1]) return decodeURIComponent(hashMatch[1]);
    } catch {
      // Fallback
    }
    return null;
  };

  const [selectedPostId, setSelectedPostId] = useState<string | null>(() => getRequestedPostParam());
  const selectedPost = selectedPostId
    ? posts.find((p) => p.id === selectedPostId || p.slug === selectedPostId) || null
    : null;
  const [likedPosts, setLikedPosts] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem("blog_liked_posts");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [bookmarkedPosts, setBookmarkedPosts] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem("blog_bookmarked_posts");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [showShareToast, setShowShareToast] = useState(false);
  const [newsletterEmail, setNewsletterEmail] = useState("");
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [comments, setComments] = useState<Record<string, Array<{ author: string; text: string; time: string }>>>({
    "paris-secrets": [
      { author: "Sarah Jenkins", text: "This is amazing! I visited Passage Jouffroy last year and it felt like stepping into Narnia. Thanks for the tip about weekdays!", time: "2 days ago" },
      { author: "Marc Dubois", text: "As a Parisian, I confirm that Cour de Damoye is a masterpiece of calm. Great article!", time: "1 day ago" }
    ],
    "tokyo-districts": [
      { author: "Liam Chen", text: "Excellent contrast comparison. Going to Tokyo next month and will definitely follow your morning/evening plan!", time: "3 hours ago" }
    ]
  });
  const [newCommentName, setNewCommentName] = useState("");
  const [newCommentText, setNewCommentText] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem("blog_liked_posts", JSON.stringify(likedPosts));
    } catch (_) {}
  }, [likedPosts]);

  useEffect(() => {
    try {
      localStorage.setItem("blog_bookmarked_posts", JSON.stringify(bookmarkedPosts));
    } catch (_) {}
  }, [bookmarkedPosts]);

  // Handle Share link copy
  const handleShare = async (e: React.MouseEvent, post: BlogPost) => {
    e.stopPropagation();
    const url = `${window.location.origin}/#/blog?post=${encodeURIComponent(post.id)}`;
    
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = url;
        textArea.style.position = "fixed";
        textArea.style.left = "-999999px";
        textArea.style.top = "-999999px";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        document.execCommand("copy");
        textArea.remove();
      }
      setShowShareToast(true);
      setTimeout(() => setShowShareToast(false), 2500);
    } catch (err) {
      console.error("Failed to copy link", err);
    }
  };

  const handleLike = (e: React.MouseEvent, postId: string) => {
    e.stopPropagation();
    setLikedPosts((prev) =>
      prev.includes(postId) ? prev.filter((id) => id !== postId) : [...prev, postId]
    );
  };

  const handleBookmark = (e: React.MouseEvent, postId: string) => {
    e.stopPropagation();
    setBookmarkedPosts((prev) =>
      prev.includes(postId) ? prev.filter((id) => id !== postId) : [...prev, postId]
    );
  };

  const handleCommentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommentName.trim() || !newCommentText.trim() || !selectedPost) return;

    const newComment = {
      author: newCommentName.trim(),
      text: newCommentText.trim(),
      time: "Just now"
    };

    setComments((prev) => ({
      ...prev,
      [selectedPost.id]: [...(prev[selectedPost.id] || []), newComment]
    }));

    setNewCommentName("");
    setNewCommentText("");
  };

  const handleNewsletterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    setIsSubscribed(true);
    setTimeout(() => {
      setNewsletterEmail("");
    }, 4000);
  };

  // Filter posts based on search and category
  const filteredPosts = posts.filter((post) => {
    const isPublished = !post.status || post.status === 'Published';
    const matchesCategory = selectedCategory === "All" || post.category === selectedCategory;
    const matchesSearch =
      post.title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      post.excerpt?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      post.tags?.some((t) => t.toLowerCase().includes(searchTerm.toLowerCase()));
    return isPublished && matchesCategory && matchesSearch;
  });

  const categoryConfigs = [
    { label: "All", key: "catAll", icon: LayoutGrid },
    { label: "Destination Guides", key: "catTravelGuides", icon: MapPin },
    { label: "Travel Tips", key: "catTipsTricks", icon: Lightbulb },
    { label: "Food & Culture", key: "catFoodDrink", icon: UtensilsCrossed },
    { label: "Hidden Gems", key: "catTopAttractions", icon: Gem },
  ];

  // Helper to get real matching attractions for a post's city
  const getRelatedAttractions = (city?: string): Attraction[] => {
    if (!city) return [];
    return POPULAR_ATTRACTIONS.filter(
      (attr) => attr.city.toLowerCase() === city.toLowerCase()
    ).slice(0, 3);
  };

  // Synchronize selected post with query params, hash params, or path slug on load & browser navigation
  useEffect(() => {
    const syncPostFromUrl = () => {
      const requested = getRequestedPostParam();
      if (requested) {
        const post = posts.find(
          (p) => (p.id === requested || p.slug === requested) && (!p.status || p.status === 'Published')
        );
        if (post) {
          setSelectedPostId(post.id);
          window.scrollTo(0, 0);
          return;
        }
      }
      setSelectedPostId(null);
    };

    syncPostFromUrl();
    window.addEventListener("popstate", syncPostFromUrl);
    window.addEventListener("hashchange", syncPostFromUrl);
    return () => {
      window.removeEventListener("popstate", syncPostFromUrl);
      window.removeEventListener("hashchange", syncPostFromUrl);
    };
  }, [posts]);

  // Update history states cleanly (supports both /#/blog and /blog modes)
  const viewPostDetails = (post: BlogPost) => {
    setSelectedPostId(post.id);
    try {
      if (window.location.hash.startsWith("#/")) {
        window.history.pushState({}, "", `/#/blog?post=${encodeURIComponent(post.id)}`);
      } else {
        const url = new URL(window.location.href);
        url.pathname = "/blog";
        url.searchParams.set("post", post.id);
        window.history.pushState({}, "", url.toString());
      }
    } catch (e) {
      console.error(e);
    }
    window.scrollTo(0, 0);
  };

  const closePostDetails = () => {
    setSelectedPostId(null);
    try {
      if (window.location.hash.startsWith("#/")) {
        window.history.pushState({}, "", "/#/blog");
      } else {
        const url = new URL(window.location.href);
        url.pathname = "/blog";
        url.searchParams.delete("post");
        url.searchParams.delete("postId");
        url.searchParams.delete("id");
        window.history.pushState({}, "", url.toString());
      }
    } catch (e) {
      console.error(e);
    }
    window.scrollTo(0, 0);
  };

  const featuredPost = posts.find(post => (!post.status || post.status === 'Published') && post.id === "paris-secrets") || posts.find(post => !post.status || post.status === 'Published');

  return (
    <div className="py-6 sm:py-8 md:py-12 pb-24 lg:pb-12 bg-[#F8FAFC] dark:bg-slate-950 min-h-[100dvh] text-slate-800 dark:text-slate-100 transition-colors duration-300">
      {/* Toast Notification */}
      <AnimatePresence>
        {showShareToast && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.9 }}
            className="fixed bottom-24 lg:bottom-6 left-4 right-4 sm:left-auto sm:right-6 z-50 bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 px-5 py-3 rounded-xl shadow-2xl flex items-center justify-center sm:justify-start gap-2 font-semibold text-sm"
          >
            <Check className="w-4 h-4 text-emerald-500 stroke-[3px] shrink-0" />
            {t('copiedToClipboard', 'Link copied to clipboard!')}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8">
        <AnimatePresence mode="wait">
          {!selectedPost ? (
            // ================= BLOG INDEX PAGE =================
            <motion.div
              key="blog-list"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.3 }}
              className="space-y-10"
            >
              {/* Top Navigation / Breadcrumbs */}
              <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                <button
                  onClick={onBackToHome}
                  className="hover:text-[#FF385C] transition-colors cursor-pointer"
                >
                  {t('homeNav', 'Home')}
                </button>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                <span className="font-semibold text-slate-700 dark:text-slate-300">{t('travelBlog', 'Blog')}</span>
              </div>

              {/* Header with Title and Airplane / Landmark Graphic */}
              <div className="relative flex flex-col md:flex-row items-start md:items-center justify-between gap-6 pb-2">
                <div className="max-w-2xl">
                  {/* Badge */}
                  <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-rose-50 dark:bg-rose-950/40 border border-rose-200/70 dark:border-rose-900/50 text-[#FF385C] text-xs font-bold uppercase tracking-wider mb-4 shadow-sm">
                    <Tag className="w-3.5 h-3.5 fill-[#FF385C]/20" />
                    {t('blogHeroEyebrow', 'TIQSEY CHRONICLES')}
                  </div>

                  {/* Main Headline */}
                  <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-slate-900 dark:text-white leading-[1.15]">
                    {t('blogHeroTitle', 'Your Ultimate Travel Journal')}
                  </h1>

                  {/* Subtitle */}
                  <p className="mt-3 sm:mt-3.5 text-sm sm:text-lg text-slate-500 dark:text-slate-400 leading-relaxed max-w-xl">
                    {t('blogHeroSubtitle', 'Inspiring guides, local secrets, cultural stories and practical travel tips to fuel your next adventure.')}
                  </p>
                </div>

                {/* Right Side Illustration: Dotted Flight Trail, Landmarks & Origami Plane */}
                <div className="hidden md:flex items-center justify-center relative w-72 h-36 shrink-0 select-none pointer-events-none">
                  {/* Landmark Vector Background Silhouette */}
                  <svg className="w-full h-full text-slate-200 dark:text-slate-800" viewBox="0 0 300 150" fill="none">
                    {/* Stylized Eiffel & Big Ben & Colosseum silhouettes */}
                    <path d="M40 140 L50 85 L58 85 L68 140 Z" fill="currentColor" fillOpacity="0.4" />
                    <path d="M54 85 L54 60 L56 60 L56 85 Z" fill="currentColor" fillOpacity="0.4" />
                    <path d="M120 140 L120 70 L135 70 L135 140 Z" fill="currentColor" fillOpacity="0.35" />
                    <path d="M127.5 70 L127.5 50 L127.5 50" stroke="currentColor" strokeWidth="2" strokeOpacity="0.4" />
                    <circle cx="127.5" cy="80" r="4" fill="currentColor" fillOpacity="0.6" />
                    <path d="M180 140 C180 110 220 110 220 140 Z" fill="currentColor" fillOpacity="0.3" />

                    {/* Dotted curved flight route */}
                    <path
                      d="M20 120 Q 90 20, 170 80 T 260 30"
                      fill="none"
                      stroke="#FF385C"
                      strokeWidth="2.5"
                      strokeDasharray="6 6"
                      strokeLinecap="round"
                      strokeOpacity="0.75"
                    />
                  </svg>

                  {/* 3D-styled Origami Red Paper Airplane */}
                  <motion.div
                    animate={{ y: [-3, 4, -3], rotate: [0, 2, 0] }}
                    transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
                    className="absolute right-4 top-2 drop-shadow-lg"
                  >
                    <svg width="64" height="64" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <polygon points="10,45 88,12 48,88 44,54" fill="#FF385C" />
                      <polygon points="88,12 44,54 10,45" fill="#FF5A79" />
                      <polygon points="44,54 48,88 62,60" fill="#D91B42" />
                    </svg>
                  </motion.div>
                </div>
              </div>

              {/* Large Featured Post Banner */}
              {searchTerm === "" && selectedCategory === "All" && featuredPost && (
                <div
                  onClick={() => viewPostDetails(featuredPost)}
                  className="group relative bg-white dark:bg-slate-900 rounded-3xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 cursor-pointer border border-slate-150/70 dark:border-slate-800 grid grid-cols-1 lg:grid-cols-12 gap-0"
                  id="featured-post"
                >
                  {/* Left Half: Image */}
                  <div className="lg:col-span-6 xl:col-span-7 h-[280px] sm:h-[360px] lg:h-full relative overflow-hidden bg-slate-100 dark:bg-slate-800">
                    <img
                      src={featuredPost.imageUrl}
                      alt={featuredPost.title}
                      className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                      referrerPolicy="no-referrer"
                    />
                    
                    {/* Top-Left Badge: Featured Story */}
                    <div className="absolute top-4 left-4 bg-[#FF385C] text-white px-3.5 py-1.5 rounded-full text-xs font-extrabold uppercase tracking-wider shadow-md flex items-center gap-1.5">
                      <Star className="w-3.5 h-3.5 fill-white" />
                      Featured Story
                    </div>

                    {/* Bottom-Left Badge: Location */}
                    {featuredPost.city && (
                      <div className="absolute bottom-4 left-4 bg-black/60 backdrop-blur-md text-white text-xs font-semibold px-3 py-1.5 rounded-full flex items-center gap-1.5 shadow">
                        <MapPin className="w-3.5 h-3.5 text-[#FF385C]" />
                        {featuredPost.city}
                      </div>
                    )}
                  </div>

                  {/* Right Half: Content */}
                  <div className="lg:col-span-6 xl:col-span-5 p-6 sm:p-9 flex flex-col justify-between">
                    <div className="space-y-3.5">
                      {/* Meta */}
                      <div className="flex items-center gap-4 text-xs font-semibold text-slate-400 dark:text-slate-500">
                        <span className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5" />
                          {featuredPost.publishedAt?.includes('T') ? new Date(featuredPost.publishedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : featuredPost.publishedAt}
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" />
                          {featuredPost.readTime}
                        </span>
                      </div>

                      {/* Title */}
                      <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white group-hover:text-[#FF385C] dark:group-hover:text-[#FF385C] transition-colors tracking-tight leading-snug">
                        {featuredPost.title}
                      </h2>

                      {/* Excerpt */}
                      <p className="text-slate-500 dark:text-slate-400 text-sm sm:text-base leading-relaxed line-clamp-3">
                        {featuredPost.excerpt}
                      </p>
                    </div>

                    {/* Author & Action Row */}
                    <div className="pt-5 sm:pt-6 border-t border-slate-100 dark:border-slate-800 mt-6 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={featuredPost.author.avatarUrl}
                          alt={featuredPost.author.name}
                          className="w-10 h-10 rounded-full object-cover ring-2 ring-rose-100 dark:ring-slate-700 shrink-0"
                          referrerPolicy="no-referrer"
                          decoding="async"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-slate-900 dark:text-slate-100 leading-none truncate">
                            {featuredPost.author.name}
                          </p>
                          <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 truncate">
                            {featuredPost.author.role}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={(e) => handleLike(e, featuredPost.id)}
                          className={`w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center rounded-full border transition-all cursor-pointer ${
                            likedPosts.includes(featuredPost.id)
                              ? "bg-rose-50 border-rose-100 text-rose-500 dark:bg-rose-950/20 dark:border-rose-900/40"
                              : "border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-500 hover:border-rose-200"
                          }`}
                          title="Like Post"
                          aria-label="Like Post"
                        >
                          <Heart className={`w-4 h-4 ${likedPosts.includes(featuredPost.id) ? "fill-current" : ""}`} />
                        </button>
                        <button
                          onClick={(e) => handleBookmark(e, featuredPost.id)}
                          className={`w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center rounded-full border transition-all cursor-pointer ${
                            bookmarkedPosts.includes(featuredPost.id)
                              ? "bg-rose-50 border-rose-200 text-[#FF385C]"
                              : "border-slate-200 dark:border-slate-700 text-slate-400 hover:text-[#FF385C] hover:border-rose-200"
                          }`}
                          title="Save Bookmark"
                          aria-label="Save Bookmark"
                        >
                          <Bookmark className={`w-4 h-4 ${bookmarkedPosts.includes(featuredPost.id) ? "fill-current" : ""}`} />
                        </button>
                        <button
                          onClick={(e) => handleShare(e, featuredPost)}
                          className="w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center rounded-full border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-all cursor-pointer"
                          title="Share Link"
                          aria-label="Share Link"
                        >
                          <Share2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Filters & Search Bar */}
              <div className="bg-white dark:bg-slate-900 p-3 sm:p-4 rounded-2xl shadow-sm border border-slate-150/70 dark:border-slate-800 flex flex-col md:flex-row gap-3.5 md:gap-4 justify-between items-stretch md:items-center">
                {/* Category Tags with Icons */}
                <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto pb-1 md:pb-0 scrollbar-none select-none">
                  {categoryConfigs.map(({ label, key, icon: IconComponent }) => {
                    const isActive = selectedCategory === label;
                    return (
                      <button
                        key={label}
                        onClick={() => setSelectedCategory(label)}
                        className={`px-3.5 sm:px-4 min-h-[40px] rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all duration-200 cursor-pointer flex items-center gap-2 shrink-0 ${
                          isActive
                            ? "bg-[#FF385C] text-white shadow-sm shadow-[#FF385C]/20"
                            : "bg-slate-50 hover:bg-slate-100 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-750 dark:text-slate-300"
                        }`}
                      >
                        <IconComponent className={`w-3.5 h-3.5 ${isActive ? "text-white" : "text-slate-500 dark:text-slate-400"}`} />
                        <span>{t(key || label, label)}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Search Input */}
                <div className="relative w-full md:w-80">
                  <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder={t('searchArticlesPlaceholder', 'Search articles, destinations, or tips...')}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 pl-10 pr-4 text-sm focus:outline-none focus:border-[#FF385C]/60 dark:focus:border-[#FF385C]/60 text-slate-800 dark:text-slate-200 transition-all placeholder:text-slate-400"
                  />
                </div>
              </div>

              {/* Latest Stories Section Header */}
              <div className="flex items-center justify-between pt-2">
                <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                  {searchTerm || selectedCategory !== "All" ? `Stories (${filteredPosts.length})` : "Latest Stories"}
                </h2>
                {(searchTerm !== "" || selectedCategory !== "All") && (
                  <button
                    onClick={() => {
                      setSearchTerm("");
                      setSelectedCategory("All");
                    }}
                    className="text-[#FF385C] font-bold text-sm hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    View all articles
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Articles Grid (Tokyo, Amalfi, Amsterdam cards) */}
              {filteredPosts.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                  {filteredPosts
                    .filter((post) => !(searchTerm === "" && selectedCategory === "All" && featuredPost && post.id === featuredPost.id))
                    .map((post) => {
                    const isLiked = likedPosts.includes(post.id);
                    const isBookmarked = bookmarkedPosts.includes(post.id);
                    return (
                      <motion.article
                        key={post.id}
                        layout
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => viewPostDetails(post)}
                        className="group bg-white dark:bg-slate-900 rounded-2xl overflow-hidden shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 border border-slate-150/70 dark:border-slate-800 flex flex-col justify-between h-full cursor-pointer"
                      >
                        <div>
                          {/* Article Cover Image */}
                          <div className="h-48 relative overflow-hidden bg-slate-100 dark:bg-slate-800">
                            <img
                              src={post.imageUrl}
                              alt={post.title}
                              className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                              referrerPolicy="no-referrer"
                            />
                            <div className="absolute top-3 left-3 bg-slate-900/80 text-white dark:bg-slate-900/95 text-[10px] font-black tracking-widest uppercase px-2.5 py-1 rounded-md backdrop-blur-sm shadow-sm">
                              {post.category}
                            </div>
                          </div>

                          {/* Content */}
                          <div className="p-6 space-y-2.5">
                            <div className="flex items-center gap-3 text-xs text-slate-400 dark:text-slate-500 font-semibold">
                              <span className="flex items-center gap-1">
                                <Calendar className="w-3.5 h-3.5" />
                                {post.publishedAt?.includes('T') ? new Date(post.publishedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : post.publishedAt}
                              </span>
                              <span>•</span>
                              <span className="flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5" />
                                {post.readTime}
                              </span>
                            </div>

                            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white leading-snug group-hover:text-[#FF385C] transition-colors line-clamp-2">
                              {post.title}
                            </h3>

                            <p className="text-slate-500 dark:text-slate-400 text-sm leading-relaxed line-clamp-3">
                              {post.excerpt}
                            </p>
                          </div>
                        </div>

                        {/* Footer details */}
                        <div className="px-5 sm:px-6 py-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/40 dark:bg-slate-900/40">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={post.author.avatarUrl}
                              alt={post.author.name}
                              className="w-8 h-8 rounded-full object-cover ring-2 ring-rose-50 dark:ring-slate-700 shrink-0"
                              referrerPolicy="no-referrer"
                              loading="lazy"
                              decoding="async"
                            />
                            <div className="text-left min-w-0">
                              <span className="block text-xs font-bold text-slate-800 dark:text-slate-200 leading-none truncate">
                                {post.author.name}
                              </span>
                              <span className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 block leading-none truncate">
                                {post.author.role.split(" & ")[0]}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              onClick={(e) => handleLike(e, post.id)}
                              className={`w-9 h-9 flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer ${
                                isLiked ? "text-rose-500" : "text-slate-400"
                              }`}
                              title="Like"
                              aria-label="Like"
                            >
                              <Heart className={`w-4 h-4 ${isLiked ? "fill-current" : ""}`} />
                            </button>
                            <button
                              onClick={(e) => handleBookmark(e, post.id)}
                              className={`w-9 h-9 flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer ${
                                isBookmarked ? "text-[#FF385C]" : "text-slate-400"
                              }`}
                              title="Bookmark"
                              aria-label="Bookmark"
                            >
                              <Bookmark className={`w-4 h-4 ${isBookmarked ? "fill-current" : ""}`} />
                            </button>
                            <button
                              onClick={(e) => handleShare(e, post)}
                              className="w-9 h-9 flex items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                              title="Share"
                              aria-label="Share"
                            >
                              <Share2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </motion.article>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-3xl border border-slate-150 dark:border-slate-800">
                  <Compass className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-4 animate-pulse" />
                  <h3 className="text-xl font-bold text-slate-700 dark:text-slate-300">
                    No articles found
                  </h3>
                  <p className="text-slate-500 dark:text-slate-500 mt-2 max-w-sm mx-auto text-sm">
                    We couldn't find any articles matching "{searchTerm}". Try checking your spelling or adjusting your filters.
                  </p>
                  <button
                    onClick={() => {
                      setSearchTerm("");
                      setSelectedCategory("All");
                    }}
                    className="mt-6 px-5 py-2.5 bg-[#FF385C] text-white rounded-xl text-sm font-bold shadow-md hover:bg-[#E00B41] transition-colors cursor-pointer"
                  >
                    {t('resetSearch', 'Reset Search')}
                  </button>
                </div>
              )}
            </motion.div>
          ) : (
            // ================= BLOG DETAIL PAGE (READING MODE) =================
            <motion.div
              key="blog-detail"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.3 }}
              className="max-w-[840px] mx-auto"
            >
              {/* Reading mode header bar */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 mb-6 sm:mb-8 pb-4 border-b border-slate-200/60 dark:border-slate-850/60">
                <button
                  onClick={closePostDetails}
                  className="flex items-center gap-2 min-h-[40px] px-3.5 text-sm font-bold text-slate-700 dark:text-slate-300 hover:text-[#FF385C] dark:hover:text-[#FF385C] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm transition-all cursor-pointer group"
                >
                  <ChevronLeft className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" />
                  {t('backToBlog', 'Back to Journal')}
                </button>

                <div className="flex items-center gap-2">
                  <button
                    onClick={(e) => handleLike(e, selectedPost.id)}
                    className={`flex items-center gap-1.5 min-h-[40px] px-3.5 text-xs font-extrabold rounded-xl border transition-all cursor-pointer ${
                      likedPosts.includes(selectedPost.id)
                        ? "bg-rose-50 border-rose-100 text-rose-500 dark:bg-rose-950/20 dark:border-rose-900/40"
                        : "bg-white border-slate-200 text-slate-500 hover:text-rose-500 dark:bg-slate-900 dark:border-slate-800"
                    }`}
                  >
                    <Heart className={`w-3.5 h-3.5 ${likedPosts.includes(selectedPost.id) ? "fill-current" : ""}`} />
                    <span>{likedPosts.includes(selectedPost.id) ? t('liked', 'Liked') : t('like', 'Like')}</span>
                  </button>

                  <button
                    onClick={(e) => handleBookmark(e, selectedPost.id)}
                    className={`flex items-center gap-1.5 min-h-[40px] px-3.5 text-xs font-extrabold rounded-xl border transition-all cursor-pointer ${
                      bookmarkedPosts.includes(selectedPost.id)
                        ? "bg-rose-50 border-rose-200 text-[#FF385C] dark:bg-rose-950/30"
                        : "bg-white border-slate-200 text-slate-500 hover:text-[#FF385C] dark:bg-slate-900 dark:border-slate-800"
                    }`}
                  >
                    <Bookmark className={`w-3.5 h-3.5 ${bookmarkedPosts.includes(selectedPost.id) ? "fill-current" : ""}`} />
                    <span>{bookmarkedPosts.includes(selectedPost.id) ? t('saved', 'Saved') : t('save', 'Save')}</span>
                  </button>

                  <button
                    onClick={(e) => handleShare(e, selectedPost)}
                    className="w-10 h-10 flex items-center justify-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white shadow-sm transition-all cursor-pointer"
                    title={t('shareArticle', 'Share Article Link')}
                    aria-label={t('shareArticle', 'Share Article Link')}
                  >
                    <Share2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Cover Article details */}
              <article className="space-y-6">
                <div className="space-y-4">
                  <span className="inline-block bg-rose-50 text-[#FF385C] dark:bg-rose-950/40 border border-rose-200/60 dark:border-rose-900/50 text-xs font-black tracking-widest uppercase px-3.5 py-1.5 rounded-full">
                    {selectedPost.category}
                  </span>

                  <h1 className="text-2xl sm:text-4xl md:text-5xl font-black text-slate-900 dark:text-white leading-tight tracking-tight">
                    {selectedPost.title}
                  </h1>

                  {/* Author / Date Bar */}
                  <div className="flex flex-wrap items-center gap-4 py-4 border-y border-slate-150 dark:border-slate-800/80 justify-between">
                    <div className="flex items-center gap-3">
                      <img
                        src={selectedPost.author.avatarUrl}
                        alt={selectedPost.author.name}
                        className="w-11 h-11 rounded-full object-cover ring-2 ring-rose-100 dark:ring-slate-700 shrink-0"
                        referrerPolicy="no-referrer"
                        decoding="async"
                      />
                      <div className="text-left">
                        <p className="font-extrabold text-sm text-slate-800 dark:text-slate-100 leading-none">
                          {selectedPost.author.name}
                        </p>
                        <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 leading-none">
                          {selectedPost.author.role}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 text-xs font-semibold text-slate-400 dark:text-slate-500">
                      <span className="flex items-center gap-1.5">
                        <Calendar className="w-4 h-4" />
                        {selectedPost.publishedAt?.includes('T') ? new Date(selectedPost.publishedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : selectedPost.publishedAt}
                      </span>
                      <span>•</span>
                      <span className="flex items-center gap-1.5">
                        <Clock className="w-4 h-4" />
                        {selectedPost.readTime}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Hero Image */}
                <div className="rounded-2xl sm:rounded-3xl overflow-hidden h-[220px] sm:h-[360px] md:h-[420px] shadow-sm relative bg-slate-100 dark:bg-slate-800">
                  <img
                    src={selectedPost.imageUrl}
                    alt={selectedPost.title}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                    decoding="async"
                  />
                </div>

                {/* Article Prose Content */}
                <div className="prose prose-slate dark:prose-invert max-w-none break-words overflow-x-auto text-slate-700 dark:text-slate-300 leading-relaxed text-base sm:text-lg space-y-6 pt-4 font-normal markdown-body">
                  <Markdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeRaw]}>
                    {(selectedPost.content || []).join('\n\n')}
                  </Markdown>
                </div>

                {/* Tags section */}
                <div className="flex flex-wrap items-center gap-2 pt-6 border-b border-slate-150 dark:border-slate-800 pb-8">
                  {(selectedPost.tags || []).map((tag) => (
                    <button
                      type="button"
                      key={tag}
                      onClick={() => {
                        setSelectedCategory("All");
                        setSearchTerm(tag);
                        closePostDetails();
                      }}
                      className="text-xs bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 font-bold px-3.5 py-1.5 rounded-lg cursor-pointer transition-colors"
                    >
                      #{tag}
                    </button>
                  ))}
                </div>

                {/* ================= INTEGRATED REAL BOOKING SECTION ================= */}
                {getRelatedAttractions(selectedPost.city).length > 0 && (
                  <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-150 dark:border-slate-800 shadow-sm space-y-6 mt-10">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-[#FF385C] font-extrabold text-sm uppercase tracking-wider">
                        <BookOpen className="w-4 h-4" />
                        Inspired to Explore?
                      </div>
                      <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                        Top Activities & Attractions in {selectedPost.city}
                      </h3>
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        Read the guide, now live the story. Book instant tickets with fast-track entry options on our verified platform.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {getRelatedAttractions(selectedPost.city).map((attr) => {
                        const bookingPortalUrl = buildBookingPortalUrl(attr);
                        return (
                          <a
                            key={attr.id}
                            href={bookingPortalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`${attr.name} — ${t('secureBookingPortal', 'Secure Booking Portal')}`}
                            className="group/item flex flex-col justify-between bg-slate-50 dark:bg-slate-800 border border-slate-150 dark:border-slate-700 rounded-2xl overflow-hidden p-3 transition-all hover:bg-slate-100/70 dark:hover:bg-slate-750 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF385C]"
                          >
                            <div>
                              <div className="h-28 rounded-xl overflow-hidden relative mb-2.5 bg-slate-200 dark:bg-slate-800 shrink-0">
                                <img
                                  src={attr.imageUrl}
                                  alt={attr.name}
                                  className="w-full h-full object-cover transition-transform duration-300 group-hover/item:scale-105"
                                  referrerPolicy="no-referrer"
                                />
                              </div>
                              <h4 className="font-extrabold text-slate-900 dark:text-white text-sm line-clamp-1 leading-snug group-hover/item:text-[#FF385C] transition-colors">
                                {attr.name}
                              </h4>
                              <div className="flex items-center gap-1 mt-1">
                                <Star className="w-3 h-3 text-amber-500 fill-current" />
                                <span className="text-xs font-extrabold text-slate-700 dark:text-slate-300">
                                  {attr.rating}
                                </span>
                                <span className="text-[10px] text-slate-400">
                                  ({attr.reviewsCount})
                                </span>
                              </div>
                            </div>

                            <div className="mt-3 pt-3 border-t border-slate-200/50 dark:border-slate-700 flex items-center justify-between">
                              <div>
                                <p className="text-[10px] text-slate-400 leading-none">Price starts at</p>
                                <p className="text-sm font-black text-slate-900 dark:text-white mt-0.5">
                                  €{attr.price}
                                </p>
                              </div>

                              <span
                                className="px-3 py-1.5 bg-[#FF385C] group-hover/item:bg-[#E00B41] text-white rounded-lg text-xs font-extrabold shadow-sm transition-all flex items-center gap-1"
                              >
                                <Ticket className="w-3 h-3 group-hover/item:rotate-12 transition-transform" />
                                Book Now
                              </span>
                            </div>
                          </a>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* ================= INTERACTIVE COMMENTS SECTION ================= */}
                <div className="bg-slate-50 dark:bg-slate-900/60 rounded-3xl p-6 sm:p-8 space-y-6 border border-slate-150 dark:border-slate-800 mt-10">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="w-5 h-5 text-[#FF385C]" />
                    <h3 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                      {t('comments', 'Comments')} ({(comments[selectedPost.id] || []).length})
                    </h3>
                  </div>

                  {/* Comment Feed */}
                  <div className="space-y-4 max-h-[350px] overflow-y-auto pr-2 scrollbar-none">
                    {(comments[selectedPost.id] || []).length > 0 ? (
                      (comments[selectedPost.id] || []).map((cmt, idx) => (
                        <div
                          key={idx}
                          className="bg-white dark:bg-slate-900 p-4 rounded-2xl shadow-sm border border-slate-150 dark:border-slate-800"
                        >
                          <div className="flex items-center justify-between mb-2">
                            <span className="font-extrabold text-slate-800 dark:text-slate-200 text-sm">
                              {cmt.author}
                            </span>
                            <span className="text-[11px] text-slate-400 dark:text-slate-500">
                              {cmt.time}
                            </span>
                          </div>
                          <p className="text-slate-600 dark:text-slate-350 text-sm leading-relaxed">
                            {cmt.text}
                          </p>
                        </div>
                      ))
                    ) : (
                      <div className="text-center py-6 text-slate-400 text-sm">
                        {t('noCommentsYet', 'No comments yet. Be the first to start the conversation!')}
                      </div>
                    )}
                  </div>

                  {/* Comment Form */}
                  <form onSubmit={handleCommentSubmit} className="space-y-3 pt-4 border-t border-slate-200/60 dark:border-slate-800/60">
                    <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
                      {t('shareThoughts', 'Share your thoughts')}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        type="text"
                        value={newCommentName}
                        onChange={(e) => setNewCommentName(e.target.value)}
                        placeholder={t('yourNamePlaceholder', 'Your Name')}
                        className="sm:col-span-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#FF385C]/60 text-slate-800 dark:text-slate-200 transition-all"
                        required
                      />
                      <div className="sm:col-span-2 relative">
                        <input
                          type="text"
                          value={newCommentText}
                          onChange={(e) => setNewCommentText(e.target.value)}
                          placeholder={t('addCommentPlaceholder', 'Add a comment...')}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl pl-4 pr-12 py-2.5 text-sm focus:outline-none focus:border-[#FF385C]/60 text-slate-800 dark:text-slate-200 transition-all"
                          required
                        />
                        <button
                          type="submit"
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 bg-[#FF385C] hover:bg-[#E00B41] text-white rounded-lg transition-colors cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </form>
                </div>
              </article>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

