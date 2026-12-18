export const SITE_URL = "https://iubdc.vercel.app";
export const SITE_NAME = "IUB Debate Club (IUBDC)";
export const SITE_TITLE =
  "IUB Debate Club (IUBDC) | Parliamentary Debate, Motions and Tournaments";
export const SITE_DESCRIPTION =
  "Official platform of the Independent University, Bangladesh Debate Club. Explore 46,000+ parliamentary debate motions, build research briefs, join live judge-led chambers, and follow IUBDC achievements.";
export const SITE_KEYWORDS = [
  "IUB Debate Club",
  "IUBDC",
  "Independent University Bangladesh debate",
  "parliamentary debate Bangladesh",
  "debate motions",
  "Asian Parliamentary debate",
  "British Parliamentary debate",
  "debate tournaments Bangladesh",
  "UADC Asian Open Champions",
  "WUDC ESL Quarterfinalists",
];
export const OG_IMAGE = {
  url: "/hall.webp",
  width: 1672,
  height: 941,
  alt: "IUB Debate Club parliamentary debate hall",
};

export const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "EducationalOrganization",
      "@id": `${SITE_URL}/#organization`,
      name: "Independent University, Bangladesh Debate Club",
      alternateName: ["IUB Debate Club", "IUBDC"],
      url: SITE_URL,
      logo: `${SITE_URL}/iubdc-logo-plum.png`,
      image: `${SITE_URL}/hall.webp`,
      description: SITE_DESCRIPTION,
      parentOrganization: {
        "@type": "CollegeOrUniversity",
        name: "Independent University, Bangladesh",
        alternateName: "IUB",
        url: "https://iub.edu.bd",
      },
      address: {
        "@type": "PostalAddress",
        addressLocality: "Dhaka",
        addressCountry: "BD",
      },
      member: [
        { "@type": "Person", name: "Namira Nisa", jobTitle: "President" },
        { "@type": "Person", name: "Farhan Sadeque", jobTitle: "Vice President" },
      ],
      award: [
        "United Asian Debate Championship Asian Open Champions, 2018",
        "World University Debate Championship ESL Quarterfinalists, 2024",
        "Bangladesh Debating Council Nationals Champions, 2022",
        "BUTEX Entwine 3.0 National Runner-Up, 2025",
      ],
      knowsAbout: [
        "Asian Parliamentary debate",
        "British Parliamentary debate",
        "Debate adjudication",
        "Debate motions",
        "Public speaking",
      ],
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: SITE_NAME,
      alternateName: "IUBDC",
      description: SITE_DESCRIPTION,
      inLanguage: "en",
      publisher: { "@id": `${SITE_URL}/#organization` },
      potentialAction: {
        "@type": "SearchAction",
        target: {
          "@type": "EntryPoint",
          urlTemplate: `${SITE_URL}/motions?q={search_term_string}`,
        },
        "query-input": "required name=search_term_string",
      },
    },
    {
      "@type": "WebApplication",
      "@id": `${SITE_URL}/#app`,
      url: SITE_URL,
      name: "IUBDC Debate Platform",
      applicationCategory: "EducationalApplication",
      operatingSystem: "Web, Android",
      description:
        "Live judge-led parliamentary debate chambers, a 46,000+ motion library with research briefs, club tournaments, official ballots and debater practice availability.",
      featureList: [
        "Asian and British Parliamentary debate rooms",
        "Structured speaker timers and POI tracking",
        "Judge rubric scorecards and written adjudication",
        "46,000+ tournament debate motions",
        "Government and Opposition research briefs",
        "Club tournaments and official ballots",
      ],
      provider: { "@id": `${SITE_URL}/#organization` },
    },
    {
      "@type": "FAQPage",
      "@id": `${SITE_URL}/#faq`,
      mainEntity: [
        {
          "@type": "Question",
          name: "What is IUBDC?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "IUBDC is the Debate Club of Independent University, Bangladesh. Its platform supports live parliamentary debate, motion research, club tournaments and official adjudication.",
          },
        },
        {
          "@type": "Question",
          name: "What debate formats does IUBDC use?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "IUBDC supports Asian Parliamentary and British Parliamentary debate, with structured speaker timers, private team preparation rooms, points of information tracking and judge scorecards.",
          },
        },
        {
          "@type": "Question",
          name: "How many debate motions are in the IUBDC library?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "The IUBDC motion library contains more than 46,000 real tournament motions and can generate grounded Government and Opposition research briefs.",
          },
        },
        {
          "@type": "Question",
          name: "What is IUBDC's biggest international achievement?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "IUBDC won the Asian Open Championship at the United Asian Debate Championship in Bandung, Indonesia in 2018, becoming the first institution from Bangladesh to win that title. IUBDC also reached the ESL Quarterfinals at the World University Debate Championship in 2024.",
          },
        },
      ],
    },
  ],
};
