"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

type ProjectCopy = { description: string; tech?: string; name?: string };

export type Translations = {
  nav: { gymvibe: string; proyectos: string; testimonios: string; sobreMi: string; stack: string; contacto: string; openMenu: string; share: string; copied: string; shareText: string };
  hero: {
    greeting: string;
    headingPre: string;
    headingHighlight: string;
    headingPost: string;
    paragraphPre: string;
    paragraphPost: string;
    more: string;
    ctaPrimary: string;
    ctaSecondary: string;
  };
  trustedBy: { label: string; viewSite: string; viewInstagram: string };
  featured: { badge: string; description: string; liveLink: string; viewProject: string };
  other: {
    badge: string;
    title: string;
    demo: string;
    code: string;
    viewProject: string;
    projects: { reservista: ProjectCopy; solutar: ProjectCopy; agenda: ProjectCopy; lifeos: ProjectCopy; microtaller: ProjectCopy; citas: ProjectCopy };
  };
  testimonials: { badge: string; title: string; subtitle: string; drag: string; prev: string; next: string; leaveOne: string; readMore: string; close: string };
  review: {
    badge: string;
    title: string;
    subtitle: string;
    name: string;
    namePh: string;
    role: string;
    rolePh: string;
    company: string;
    companyPh: string;
    project: string;
    projectPh: string;
    rating: string;
    ratingLabels: [string, string, string, string, string];
    message: string;
    messagePh: string;
    optional: string;
    submit: string;
    sending: string;
    invalid: string;
    serverError: string;
    thanksTitle: string;
    thanksBody: string;
    backHome: string;
  };
  about: { badge: string; title: string; paragraph: string };
  stack: { badge: string };
  contact: { badge: string; title: string; subtitle: string };
  intro: { scroll: string; skip: string; phrase: string; loading: string; credit: string; backToTop: string };
};

const translations: Record<"es" | "en", Translations> = {
  es: {
    nav: { gymvibe: "GymVibe", proyectos: "Proyectos", testimonios: "Testimonios", sobreMi: "Sobre mí", stack: "Stack", contacto: "Contacto", openMenu: "Abrir menú", share: "Compartir", copied: "¡Link copiado!", shareText: "Mira mi portafolio: transformo ideas en software." },
    hero: {
      greeting: "Hola, soy Janfred",
      headingPre: "Transformo ",
      headingHighlight: "ideas",
      headingPost: " en software",
      paragraphPre: "Developer junior construyendo productos reales. Actualmente trabajando en ",
      paragraphPost: ", un SaaS de gestión para gimnasios en LATAM.",
      more: "...y más",
      ctaPrimary: "Ver GymVibe",
      ctaSecondary: "Contáctame",
    },
    trustedBy: { label: "Clientes y productos", viewSite: "Ver sitio", viewInstagram: "Ver Instagram" },
    featured: {
      badge: "Proyecto destacado",
      description:
        "SaaS de gestión para gimnasios pequeños en LATAM. Pensado para dueños de gimnasios que hoy llevan sus cobros y membresías en cuadernos o Excel: GymVibe les da control de clientes, membresías y pagos en un solo lugar.",
      liveLink: "Ver GymVibe en vivo",
      viewProject: "Ver proyecto",
    },
    other: {
      badge: "Otros proyectos",
      title: "Más trabajo",
      demo: "Ver demo",
      code: "Código",
      viewProject: "Ver proyecto",
      projects: {
        reservista: { description: "Sistema de gestión integral para el Club de Tiro El Reservista: clientes, facturación, caja, inventario, catálogo, control de membresías, usuarios con roles y auditoría. En producción." },
        solutar: { description: "Plataforma web para Solutar, empresa de Seguridad y Salud en el Trabajo (SST) en Colombia. Gestiona inspecciones de equipos para trabajo en alturas: portal de administración, portal de clientes y generación de actas en PDF.", tech: "HTML · Tailwind CSS" },
        agenda: {
          name: "Agenda de Viajes",
          description: "App a la medida para una gerente que vive entre viajes, ferias y visitas a proveedores: agenda por año, mes y semana, legalización de gastos con soportes en PDF, actas de reunión generadas con IA a partir de sus notas y sincronización con Google Calendar. Su asistente tiene acceso de solo lectura y se entra con enlace personal, sin contraseñas.",
        },
        lifeos: {
          description: "App personal para centralizar la vida diaria: hábitos con calendario mensual, finanzas, registro de ánimo con sugerencias generadas por IA (Claude), tablero Kanban con drag & drop y un dashboard que cruza ánimo y hábitos. Instalable como PWA.",
        },
        microtaller: {
          description: "Sistema de administración para talleres de motos: agenda de citas y checklist de alistamiento, con dashboard en tiempo real.",
        },
        citas: {
          description: "Sistema de gestión de citas para un negocio pequeño: frontend en React (Vite) y backend en Flask con SQLAlchemy y SQLite.",
        },
      },
    },
    testimonials: {
      badge: "Testimonios",
      title: "Lo que dicen mis clientes",
      subtitle: "Opiniones reales de personas y negocios para los que he construido software.",
      drag: "Arrastra",
      prev: "Anterior",
      next: "Siguiente",
      leaveOne: "¿Trabajamos juntos? Deja tu opinión",
      readMore: "Leer completo",
      close: "Cerrar",
    },
    review: {
      badge: "Tu opinión",
      title: "¿Cómo fue trabajar conmigo?",
      subtitle: "Me ayuda muchísimo saber qué tal te fue. Tu comentario aparecerá en mi portafolio.",
      name: "Tu nombre",
      namePh: "Ej: Laura Gómez",
      role: "Tu cargo",
      rolePh: "Ej: Gerente",
      company: "Empresa o negocio",
      companyPh: "Ej: Club de Tiro El Reservista",
      project: "¿Qué te construí?",
      projectPh: "Ej: Un sistema para manejar la facturación, la caja y el inventario del club",
      rating: "Calificación",
      ratingLabels: ["Mala", "Regular", "Buena", "Muy buena", "Excelente"],
      message: "Tu comentario",
      messagePh: "Cuéntame cómo fue el proceso, el resultado y qué cambió en tu negocio...",
      optional: "opcional",
      submit: "Enviar opinión",
      sending: "Enviando...",
      invalid: "Revisa tu nombre, la calificación y que el comentario tenga al menos 10 caracteres.",
      serverError: "No se pudo enviar ahora mismo. Intenta de nuevo en un momento.",
      thanksTitle: "¡Gracias!",
      thanksBody: "Tu opinión ya está publicada en mi portafolio. ¡Gracias por la confianza!",
      backHome: "Ver portafolio",
    },
    about: {
      badge: "Quién soy",
      title: "Sobre mí",
      paragraph:
        "Soy Janfred, developer junior enfocado en construir productos reales, no solo proyectos de práctica. Actualmente estoy construyendo GymVibe, un SaaS para gestión de gimnasios pequeños en LATAM. Aprendo rápido apoyándome en IA y herramientas modernas para pasar de idea a producto funcionando.",
    },
    stack: { badge: "Herramientas" },
    contact: {
      badge: "Hablemos",
      title: "Contacto",
      subtitle: "¿Tienes un proyecto en mente? Convirtámoslo en software.",
    },
    intro: { scroll: "Desliza para despegar", skip: "Saltar intro", phrase: "El cielo es el límite", loading: "Preparando el despegue", credit: "Modelo 3D: NASA", backToTop: "Volver al despegue" },
  },
  en: {
    nav: { gymvibe: "GymVibe", proyectos: "Projects", testimonios: "Testimonials", sobreMi: "About", stack: "Stack", contacto: "Contact", openMenu: "Open menu", share: "Share", copied: "Link copied!", shareText: "Check out my portfolio: I turn ideas into software." },
    hero: {
      greeting: "Hi, I'm Janfred",
      headingPre: "I turn ",
      headingHighlight: "ideas",
      headingPost: " into software",
      paragraphPre: "Junior developer building real products. Currently working on ",
      paragraphPost: ", a SaaS gym management platform for Latin America.",
      more: "...and more",
      ctaPrimary: "See GymVibe",
      ctaSecondary: "Contact me",
    },
    trustedBy: { label: "Clients & products", viewSite: "Visit site", viewInstagram: "View Instagram" },
    featured: {
      badge: "Featured project",
      description:
        "SaaS gym management platform for small gyms in Latin America. Built for gym owners who currently track payments and memberships in notebooks or spreadsheets: GymVibe gives them control over clients, memberships, and payments in one place.",
      liveLink: "See GymVibe live",
      viewProject: "View project",
    },
    other: {
      badge: "Other projects",
      title: "More work",
      demo: "See demo",
      code: "Code",
      viewProject: "View project",
      projects: {
        reservista: { description: "Full management system for the El Reservista shooting club: clients, billing, cash register, inventory, catalog, membership control, role-based users, and an audit log. Live in production." },
        solutar: { description: "Web platform for Solutar, an Occupational Health and Safety (OHS) company in Colombia. Manages equipment inspections for work-at-height safety: admin dashboard, client portal, and PDF inspection reports.", tech: "HTML · Tailwind CSS" },
        agenda: {
          name: "Travel Planner",
          description: "Custom app for a manager who lives between trips, trade fairs and supplier visits: yearly, monthly and weekly agenda, expense reports with PDF receipts, AI-generated meeting minutes from her notes, and Google Calendar sync. Her assistant gets read-only access, and sign-in is a personal link with no passwords.",
        },
        lifeos: {
          description: "Personal app to centralize everyday life: habits with a monthly calendar, finances, mood tracking with AI-generated suggestions (Claude), a drag-and-drop Kanban board, and a dashboard that correlates mood and habits. Installable as a PWA.",
        },
        microtaller: {
          description: "Management system for motorcycle repair shops: appointment scheduling and an intake checklist, with a real-time dashboard.",
        },
        citas: {
          description: "Appointment management system for a small business: React (Vite) frontend and a Flask backend with SQLAlchemy and SQLite.",
        },
      },
    },
    testimonials: {
      badge: "Testimonials",
      title: "What my clients say",
      subtitle: "Real feedback from people and businesses I've built software for.",
      drag: "Drag",
      prev: "Previous",
      next: "Next",
      leaveOne: "Did we work together? Leave a review",
      readMore: "Read full review",
      close: "Close",
    },
    review: {
      badge: "Your feedback",
      title: "How was working with me?",
      subtitle: "It really helps me to know how it went. Your review will show up on my portfolio.",
      name: "Your name",
      namePh: "e.g. Laura Gómez",
      role: "Your role",
      rolePh: "e.g. Manager",
      company: "Company or business",
      companyPh: "e.g. El Reservista Shooting Club",
      project: "What did I build for you?",
      projectPh: "e.g. A system to manage the club's billing, cash register, and inventory",
      rating: "Rating",
      ratingLabels: ["Poor", "Fair", "Good", "Very good", "Excellent"],
      message: "Your review",
      messagePh: "Tell me about the process, the result, and what changed for your business...",
      optional: "optional",
      submit: "Send review",
      sending: "Sending...",
      invalid: "Check your name, the rating, and that the review has at least 10 characters.",
      serverError: "Couldn't send it right now. Please try again in a moment.",
      thanksTitle: "Thank you!",
      thanksBody: "Your review is now live on my portfolio. Thanks for your trust!",
      backHome: "See portfolio",
    },
    about: {
      badge: "Who I am",
      title: "About me",
      paragraph:
        "I'm Janfred, a junior developer focused on building real products, not just practice projects. I'm currently building GymVibe, a SaaS for managing small gyms in Latin America. I learn fast by leaning on AI and modern tools to go from idea to working product.",
    },
    stack: { badge: "Tools" },
    contact: {
      badge: "Let's talk",
      title: "Contact",
      subtitle: "Have a project in mind? Let's turn it into software.",
    },
    intro: { scroll: "Scroll to launch", skip: "Skip intro", phrase: "The sky is the limit", loading: "Preparing for launch", credit: "3D model: NASA", backToTop: "Back to launch" },
  },
};

export type Lang = keyof typeof translations;

type LanguageContextValue = {
  lang: Lang;
  toggle: () => void;
  t: Translations;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>("es");

  useEffect(() => {
    // Reads the saved language after mount, to avoid a hydration mismatch with the server-rendered "es" default.
    const saved = localStorage.getItem("lang");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved === "en" || saved === "es") setLang(saved);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  function toggle() {
    setLang((prev) => {
      const next: Lang = prev === "es" ? "en" : "es";
      localStorage.setItem("lang", next);
      return next;
    });
  }

  return (
    <LanguageContext.Provider value={{ lang, toggle, t: translations[lang] }}>
      {children}
    </LanguageContext.Provider>
  );
}

/**
 * Proveedor de solo lectura con un idioma fijo. Sirve para pintar componentes
 * reales en otra raíz de React (p. ej. la pantalla del portátil 3D, que drei
 * monta aparte y no hereda el contexto).
 */
export function StaticLanguageProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  return (
    <LanguageContext.Provider value={{ lang, toggle: () => {}, t: translations[lang] }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLanguage must be used within LanguageProvider");
  return ctx;
}
