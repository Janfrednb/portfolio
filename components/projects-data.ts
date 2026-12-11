/**
 * Datos de los proyectos (una sola fuente).
 * Los usan las secciones "Proyecto destacado" / "Más trabajo" y la pantalla
 * del portátil de la intro 3D. Los textos traducibles viven en i18n.tsx.
 */

export const featuredProject = {
  name: "GymVibe",
  url: "https://fitsaas-e9f94.web.app/index.html",
  image: "/screenshots/gymvibe-dashboard.png",
  aspect: "aspect-[1912/937]",
  stack: ["HTML5", "JavaScript", "Firebase", "Firestore", "Tailwind CSS", "Chart.js", "FullCalendar"],
};

export const otherProjects = [
  {
    key: "reservista" as const,
    name: "Polígono El Reservista",
    tech: "React · Node · Express · Prisma · PostgreSQL",
    demoUrl: "https://app.elreservista.co",
    image: "/screenshots/reservista.png",
    aspect: "aspect-[1919/802]",
  },
  {
    key: "solutar" as const,
    name: "Solutar",
    demoUrl: "https://www.solutar.com.co",
    image: "/screenshots/solutar.png",
  },
  {
    key: "agenda" as const,
    name: "Agenda de Viajes",
    tech: "React · TypeScript · Node · Express · Prisma · PostgreSQL · Cloudflare R2 · Claude API",
    image: "/screenshots/agenda.png",
    aspect: "aspect-[2160/1113]",
  },
  {
    key: "lifeos" as const,
    name: "Life OS",
    tech: "React · TypeScript · Node · Express · Prisma · PostgreSQL · Claude API",
    demoUrl: "https://life-os-frontend-coral.vercel.app",
    repoUrl: "https://github.com/Janfrednb/life-os",
    image: "/screenshots/life-os.png",
    aspect: "aspect-[1528/674]",
  },
  {
    key: "microtaller" as const,
    name: "MicroTaller",
    tech: "Python · Flask · Bootstrap",
    demoUrl: "https://microsoftware-taller.onrender.com/",
    repoUrl: "https://github.com/Janfrednb/microsoftware-taller",
    image: "/screenshots/microsoftware.png",
  },
  {
    key: "citas" as const,
    name: "Gestión de Citas",
    tech: "React · Flask · SQLAlchemy",
    repoUrl: "https://github.com/Janfrednb/api-gestion-citas",
    image: "/screenshots/api-citas.png",
    aspect: "aspect-[1904/534]",
  },
];
