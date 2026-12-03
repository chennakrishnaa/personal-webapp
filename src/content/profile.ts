/**
 * The single source of truth for all site text.
 *
 * Built from the candidate profile (01-candidate-profile.md). Rules that apply
 * to every edit here (enforced in tests/unit/content.test.ts):
 * - Never invent facts. Items marked [TODO] in the source are left out.
 * - Certifications are listed by name and issuer only: no status wording, no
 *   claims that one is current or valid, and no invented years.
 * - The Troubleshooting Agent was designed by Venkatarao. Never say he built it.
 * - Azure means Azure OpenAI only. No Azure infrastructure claims.
 * - No people-management headcount claims.
 * - No phone number and no email address anywhere (this file ships in the JS bundle).
 * - Company names as text only, no logos.
 * - No em dashes in copy.
 */
import type { Profile } from './types';

export const profile: Profile = {
  name: 'Venkatarao Gali',
  headline: 'Cloud and Agentic AI Architect',
  tagline: 'I design AI agents that operate cloud infrastructure, the platform underneath them, and business-critical applications.',
  location: 'Hyderabad, India',
  status: 'Cloud and Agentic AI Architect at Pega Systems · Hyderabad · Open to new roles, on-site, hybrid or remote',
  about:
    'I am a cloud architect based in Hyderabad. At Pega Systems I design the control plane that provisions and updates Pega Cloud infrastructure on AWS and GCP across thousands of environments, and I am the architect for its cross-region disaster recovery. Before that I worked on cloud migrations at Singapore Airlines and on architecture for banks, insurers, airlines and healthcare clients at Tata Consultancy Services. I started as a developer in 2004, and much of my consulting work has included proof of concept delivery.',

  eras: [
    {
      id: 'pega',
      company: 'Pega Systems',
      role: 'Senior Cloud Architect',
      period: '2022 - present',
      start: '2022-06',
      end: null,
      location: 'Hyderabad, India',
      summary:
        'Architecture for the Pega Cloud control plane, which provisions and updates Pega Cloud infrastructure on AWS and GCP across thousands of environments.',
      highlights: [
        'Designs and builds the Pega Cloud control plane: provisioning and updating infrastructure on AWS and GCP across thousands of environments.',
        'Architect for Pega Cloud cross-region disaster recovery on AWS and GCP: RTO 2 hours, RPO 15 minutes.',
        'Designed the Troubleshooting Agent, an AI agent for failed control-plane operations. Provisioning and update success rate went from 92% to 99%.',
        'Infrastructure sizing architect for new customer contracts and contract amendments.',
      ],
      metrics: [
        { value: 'Thousands', label: 'environments managed by the control plane' },
        { value: '5 days to hours', label: 'to provision a complete client' },
        { value: '2 h / 15 min', label: 'disaster recovery RTO / RPO' },
        { value: '92% to 99%', label: 'provisioning and update success rate' },
      ],
      projects: [
        {
          name: 'Pega Cloud control plane',
          summary:
            'The system that manages Pega Cloud infrastructure: provisioning and updating infrastructure on AWS and GCP across thousands of environments.',
          outcome: 'Provisioning a complete client went from 5 days to a few hours.',
        },
        {
          name: 'Cross-region disaster recovery',
          summary: 'Disaster recovery architecture for Pega Cloud: cross-region within AWS and within GCP.',
          outcome: 'RTO 2 hours, RPO 15 minutes. Hundreds of environments are DR-enabled.',
        },
        {
          name: 'Troubleshooting Agent',
          role: 'Designer and architect',
          summary:
            'An agentic AI system that troubleshoots errors in control-plane operations, decides whether a failed operation can be retried, and recommends the next best remediation.',
          outcome: 'Provisioning and update success rate improved from 92% to 99%.',
        },
        {
          name: 'Infrastructure sizing',
          summary: 'Sizing architecture for new customer contracts and contract amendments.',
        },
      ],
      accent: '#4fd1c5',
    },
    {
      id: 'sia',
      company: 'Singapore Airlines',
      role: 'Cloud Solution Architect',
      period: '2019 - 2022',
      start: '2019-10',
      end: '2022-05',
      summary:
        'Solution architecture for strategic initiatives: cloud-native builds and cloud migrations on AWS, reviewed against the AWS Well-Architected Framework.',
      highlights: [
        'Identified migration opportunities and evolved architectures with business, infrastructure, data, security and enterprise architects.',
        'Produced architecture specifications and presented them to senior management.',
        'Moved a media platform from an external vendor to the cloud at 90% lower cost.',
        'Embedded security, compliance and audit controls; core contributor to the Cloud CI/CD capability.',
      ],
      metrics: [
        { value: '90%', label: 'cost reduction on a media platform move to cloud' },
        { value: '~50%', label: 'cost/performance efficiency on migrated applications' },
        { value: '60%', label: 'cost benefit from the Customer-360 POC' },
      ],
      projects: [
        {
          name: 'Integrated Case Management',
          period: '2019-10 - 2020-03',
          summary:
            'A Customer-360 capability unifying a SaaS CRM, the call center, on-premise and cloud applications, with access control for users and connected applications, aimed at reducing average call duration.',
          outcome: 'The POC delivered a 60% cost benefit.',
        },
        {
          name: 'Media platform migration',
          summary: 'Moved a media platform from an external vendor to the cloud.',
          outcome: '90% cost reduction.',
        },
      ],
      accent: '#f6ad55',
    },
    {
      id: 'tcs-fullstack',
      company: 'Tata Consultancy Services',
      role: 'Full Stack Architect',
      period: '2016 - 2019',
      start: '2016-08',
      end: '2019-09',
      summary:
        'Solution and technical architecture for strategic clients; consultant and pre-sales architect for digital transformation programs.',
      highlights: [
        'Solution and technical architecture for the web-portal and mobile-app replatform at an Australian health insurer, with Okta authentication and CI/CD architecture.',
        'Presented connected-car architecture to senior management at a global automaker, then built the POC and DevOps pipeline.',
        'Hospital Without Walls: staff productivity up 40%, time-to-analysis from days to hours.',
        'ICICI Bank digital transformation: landing-page performance improved 75%.',
      ],
      metrics: [
        { value: '40%', label: 'staff productivity gain (HWOW)' },
        { value: '75%', label: 'landing-page performance improved (ICICI Bank)' },
        { value: 'days to hours', label: 'time-to-analysis (HWOW)' },
      ],
      projects: [
        {
          name: 'Membership Portal Replatform',
          client: 'Australian health insurer',
          period: '2018-07 - 2019-09',
          summary:
            'Solution and technical architecture for a web-portal and mobile-app replatform, Okta authentication, legacy backend modernization and CI/CD architecture.',
        },
        {
          name: 'Global Connected Car Experience',
          client: 'Global automaker',
          period: '2018-04 - 2018-07',
          summary:
            'Evaluated the NAFTA connected-car landscape, proposed solutions and tooling, presented the architecture to senior management, and built the POC and DevOps pipeline.',
        },
        {
          name: 'HWOW: Hospital Without Walls',
          client: 'US healthcare organization',
          period: '2018-01 - 2018-04',
          role: 'Digital Consultant',
          summary:
            'Paper flowsheets to electronic data capture with integrated charge capture and a clinical data repository; online/offline architecture and POC.',
          outcome: 'Staff productivity up 40%; time-to-analysis from days to hours.',
        },
        {
          name: 'Next Gen Flight Services',
          client: 'Large US airline',
          period: '2017-04 - 2018-01',
          summary:
            'Technology and DevOps roadmap, offline-first architecture and POCs; oversaw development and delivery.',
        },
        {
          name: 'Mobility and Digital Transformation',
          client: 'US insurer',
          period: '2017-08 - 2017-11',
          role: 'Digital Consultant',
          summary:
            'Digital roadmap for mobile-app modernization and a greenfield discounts-and-rewards program; cloud strategy; presented to senior management.',
        },
        {
          name: 'Workspace Analytics',
          client: 'S&P Global',
          period: '2017-11 - 2017-12',
          summary: 'Defined KPIs, tools and the data collection, analysis and presentation architecture.',
        },
        {
          name: 'Digital Transformation',
          client: 'ICICI Bank',
          period: '2016-03 - 2017-04',
          summary: 'Mobile-app and microservices architecture, developer advocacy and delivery support.',
          outcome: 'Landing-page performance improved 75%.',
        },
      ],
      accent: '#63b3ed',
    },
    {
      id: 'tcs-solution',
      company: 'Tata Consultancy Services',
      role: 'Solution and Technical Architect',
      period: '2012 - 2016',
      start: '2012-10',
      end: '2016-07',
      summary:
        'Architecture for web, mobile and backend services; pre-sales architect for digital transformation engagements.',
      highlights: [
        'TTD Digital Application Landscape: 5000 tps, website performance up 80% at 50% of the cost.',
        'Offline-capable web and mobile architecture for Old Mutual intermediaries.',
        'Responsive front-end framework across brands and channels for BNP Paribas Fortis, with sub-second web performance.',
        'HTML5 tablet app for Citibank on iPad and Android.',
      ],
      metrics: [
        { value: '5000 tps', label: 'throughput achieved (TTD)' },
        { value: '80%', label: 'website performance up, at 50% of the cost (TTD)' },
        { value: '< 1 s', label: 'web performance (BNP Paribas Fortis)' },
      ],
      projects: [
        {
          name: 'Digital Application Landscape',
          client: 'TTD',
          period: '2015-06 - 2016-10',
          summary:
            'Business and solution architecture, CI/CD, coding standards, data modeling, capacity planning, procurement and database migration.',
          outcome: '5000 tps; website performance up 80% at 50% of the cost.',
        },
        {
          name: 'Customer and Intermediary Transformation',
          client: 'Old Mutual',
          period: '2014-10 - 2015-02',
          summary:
            'Offline-capable web and mobile architecture for intermediaries (lead management, quotes, application submission); a Cordova plug-in for ProductXpress; MongoDB data modeling.',
        },
        {
          name: 'Easy Banking',
          client: 'BNP Paribas Fortis',
          period: '2013-03 - 2014-10',
          role: 'Technical Architect',
          summary:
            'Responsive front-end framework across brands and channels; migrated an app of hundreds of pages; code reviews and performance management.',
          outcome: 'Sub-second web performance.',
        },
        {
          name: 'Global Tablet',
          client: 'Citibank',
          period: '2012-10 - 2013-01',
          role: 'Technical Architect',
          summary:
            'HTML5 tablet app for iPad and Android; Ant Build and Cordova auto-build; performance and load testing.',
        },
      ],
      accent: '#9f7aea',
    },
    {
      id: 'solivar',
      company: 'Solivar Software',
      role: 'Developer to Technical Architect',
      period: '2004 - 2012',
      start: '2004-11',
      end: '2012-09',
      summary:
        'Grew from developer to technical architect for SaaS products: BI and ERP for small and medium businesses, and health-insurance self-service enrollment portals.',
      highlights: [
        'Benefits Junction: SaaS employee self-service enrollment portal, with build automation, release management, load balancing and capacity planning.',
        'Easlight and BIEngines: SaaS ERP and BI for production planning and inventory.',
        'Automated EDI generation and transfer for 50 insurance providers.',
      ],
      metrics: [
        { value: '50', label: 'insurance providers on automated EDI' },
        { value: '10', label: 'plan provider integrations' },
        { value: '20', label: 'reports plus a reusable reporting framework' },
      ],
      projects: [
        {
          name: 'Benefits Junction',
          client: 'Hanna Global',
          period: '2010-10 - 2012-09',
          summary:
            'SaaS employee self-service enrollment portal (Medical, Dental, Vision, Life, STD, LTD, Section 125); build automation, release management, load balancing and capacity planning.',
        },
        {
          name: 'Easlight and BIEngines',
          client: 'BioE, Cafe Coffee Day',
          period: '2008-10 - 2010-06',
          role: 'Technical Architect / Team Lead',
          summary: 'SaaS ERP and BI for production planning and inventory at small and medium businesses.',
        },
        {
          name: 'Employee Self Service',
          client: 'Clear Benefits',
          period: '2004-11 - 2008-09',
          summary:
            'Automated EDI generation and transfer for 50 insurance providers; integrations with 10 plan providers; 20 reports plus a reusable reporting framework.',
        },
      ],
      accent: '#68d391',
    },
  ],

  flagships: {
    dr: {
      id: 'dr',
      title: 'Cross-region disaster recovery',
      tagline: 'Pega Cloud disaster recovery across regions, on AWS and on GCP.',
      role: 'Architect',
      summary:
        'I am the architect for Pega Cloud disaster recovery. Each DR-enabled environment fails over to a second region of the same cloud: AWS region to AWS region, GCP region to GCP region. It targets a recovery time of 2 hours and a recovery point of 15 minutes, and hundreds of environments are DR-enabled.',
      points: [
        'Failover is region to region within the same cloud: AWS to AWS, GCP to GCP.',
        'Recovery time objective: 2 hours.',
        'Recovery point objective: 15 minutes.',
        'Hundreds of environments are DR-enabled.',
      ],
      metrics: [
        { value: '2 h', label: 'RTO' },
        { value: '15 min', label: 'RPO' },
        { value: 'Hundreds', label: 'DR-enabled environments' },
        { value: 'Thousands', label: 'environments in the fleet' },
      ],
      era: 'pega',
    },
    agent: {
      id: 'agent',
      title: 'Troubleshooting Agent',
      tagline: 'An AI agent for failed control-plane operations.',
      role: 'Designed it, as architect',
      summary:
        'I designed an agentic AI system that troubleshoots errors in Pega Cloud control-plane operations: provisioning, updates, platform upgrades and patches. It decides whether a failed operation can be retried and recommends the next best remediation it can offer.',
      points: [
        'Covers provisioning, updates, platform upgrades and patches.',
        'Decides whether a failed operation can be retried.',
        'Recommends the next best remediation action it can offer.',
        'Connects to internal knowledge, custom skills and APIs through MCP (Model Context Protocol).',
      ],
      metrics: [{ value: '92% to 99%', label: 'provisioning and update success rate' }],
      era: 'pega',
    },
  },

  certifications: [
    { id: 'togaf9', name: 'TOGAF 9 Certified', issuer: 'The Open Group', badge: '/badges/togaf9.png' },
    { id: 'cka', name: 'CKA: Certified Kubernetes Administrator', issuer: 'Cloud Native Computing Foundation', badge: '/badges/cka.png' },
    { id: 'aws-sap', name: 'AWS Certified Solutions Architect - Professional', issuer: 'Amazon Web Services', badge: '/badges/aws-sap.png' },
    { id: 'aws-saa', name: 'AWS Certified Solutions Architect - Associate', issuer: 'Amazon Web Services', badge: '/badges/aws-saa.png' },
    { id: 'aws-scs', name: 'AWS Certified Security - Specialty', issuer: 'Amazon Web Services', badge: '/badges/aws-scs.png' },
  ],

  skills: [
    {
      id: 'architecture',
      title: 'Architecture',
      items: [
        'Multi-cloud infrastructure architecture (AWS, GCP)',
        'Disaster recovery',
        'Control-plane design',
        'Infrastructure provisioning and lifecycle management',
        'Infrastructure sizing for customer contracts',
        'System design and enterprise architecture (TOGAF)',
        'AWS cloud-native design and cloud migration',
        'AWS Well-Architected reviews',
        'Microservices and integration architecture',
        'Customer-360 and CRM integration',
        'Security and compliance architecture (identity and access control, Okta, audit controls)',
        'CI/CD and DevOps',
        'Kubernetes (CKA)',
      ],
    },
    {
      id: 'ai',
      title: 'AI and agents',
      items: [
        'Autonomous agents and agent workflows',
        'MCP (Model Context Protocol) and custom agent skills',
        'RAG workflows',
        'AWS Bedrock agentic platform',
        'Azure OpenAI',
        'Agentic coding: Claude Code, GitHub Copilot, OpenCode',
      ],
    },
    {
      id: 'engineering',
      title: 'Engineering',
      items: [
        'JavaScript and Node.js',
        'Angular',
        'HTML5 and CSS',
        'Ruby on Rails',
        'Java',
        'Python',
        'MongoDB',
        'Cordova (hybrid mobile)',
      ],
    },
    {
      id: 'practice',
      title: 'Practice',
      items: [
        'Pre-sales and consulting',
        'Executive presentations',
        'Digital transformation roadmaps',
        'Proof of concept delivery',
        'Coding standards and code reviews',
        'Capacity planning',
        'Sketch and Photoshop',
      ],
    },
  ],

  domains: [
    { name: 'Airlines', examples: ['Singapore Airlines', 'Large US airline (in-flight services)'] },
    { name: 'Banking', examples: ['ICICI Bank', 'BNP Paribas Fortis', 'Citibank'] },
    {
      name: 'Insurance and health insurance',
      examples: ['Old Mutual', 'Australian health insurer', 'US insurer', 'Benefits enrollment SaaS'],
    },
    { name: 'Healthcare', examples: ['Clinical data capture'] },
    { name: 'Automotive', examples: ['Connected car'] },
    { name: 'Analytics', examples: ['S&P Global workspace analytics'] },
  ],

  education: [
    {
      degree: 'Master of Computer Applications (MCA)',
      institution: 'Gandhi Institute of Technology and Management (GITAM)',
      period: '2001 - 2004',
    },
    { degree: 'Bachelor of Commerce (BCom)', institution: 'Acharya Nagarjuna University', period: '1997 - 2000' },
  ],

  languages: [
    { name: 'English', level: 'Professional' },
    { name: 'Telugu', level: 'Native' },
    { name: 'Hindi', level: 'Intermediate' },
  ],

  links: [
    { kind: 'linkedin', label: 'LinkedIn', href: 'https://www.linkedin.com/in/g-venkat/', public: true },
    { kind: 'x', label: 'X', href: 'https://twitter.com/venkatraogali', public: true },
    { kind: 'website', label: 'venkat.app', href: 'https://venkat.app', public: true },
  ],
};

/** The only links any renderer may show. */
export const publicLinks = profile.links.filter((l) => l.public);

export default profile;
