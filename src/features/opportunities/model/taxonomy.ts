export const OPPORTUNITY_TAXONOMY_VERSION = 1 as const;

export interface TechnologyTaxon {
  name: string;
  aliases: string[];
  introductoryAliases?: string[];
}

export const TECHNOLOGY_TAXONOMY: TechnologyTaxon[] = [
  { name: 'C#', aliases: ['c#', 'c sharp'] },
  { name: '.NET', aliases: ['.net', 'dotnet'] },
  { name: '.NET Core', aliases: ['.net core', 'dotnet core'] },
  { name: '.NET 6/7/8/9', aliases: ['.net 6', '.net 7', '.net 8', '.net 9'] },
  { name: 'ASP.NET Core', aliases: ['asp.net core', 'asp net core'] },
  { name: 'MVC', aliases: ['mvc'] },
  { name: 'Razor', aliases: ['razor', 'razor pages'] },
  { name: 'ADO.NET', aliases: ['ado.net', 'ado net'] },
  { name: 'Entity Framework', aliases: ['entity framework', 'ef'] },
  { name: 'Entity Framework Core', aliases: ['entity framework core', 'ef core', 'efcore'] },
  { name: 'LINQ', aliases: ['linq'] },
  { name: 'SQL', aliases: ['sql'] },
  { name: 'SQL Server', aliases: ['sql server', 'mssql'] },
  { name: 'REST API', aliases: ['rest api', 'restful', 'apis rest', 'api rest'] },
  { name: 'GraphQL', aliases: ['graphql'] },
  { name: 'Hot Chocolate', aliases: ['hot chocolate', 'hotchocolate'] },
  { name: 'Docker', aliases: ['docker'] },
  { name: 'Docker Compose', aliases: ['docker compose', 'docker-compose'] },
  { name: 'Git', aliases: ['git'] },
  { name: 'GitHub', aliases: ['github'] },
  { name: 'Postman', aliases: ['postman'] },
  { name: 'React', aliases: ['react', 'react.js', 'reactjs'] },
  { name: 'Angular', aliases: ['angular'] },
  { name: 'TypeScript', aliases: ['typescript'] },
  { name: 'JavaScript', aliases: ['javascript'] },
  { name: 'SAP', aliases: ['sap'] },
  { name: 'Salesforce', aliases: ['salesforce'] },
  { name: 'Power BI', aliases: ['power bi', 'powerbi'] },
  { name: 'Análisis funcional', aliases: ['análisis funcional', 'analisis funcional'] },
  { name: 'Análisis de procesos', aliases: ['análisis de procesos', 'analisis de procesos'] },
  { name: 'Relevamiento', aliases: ['relevamiento'] },
  { name: 'Requerimientos', aliases: ['requerimientos', 'requisitos funcionales'] },
  { name: 'Documentación funcional', aliases: ['documentación funcional', 'documentacion funcional'] },
  { name: 'Casos de uso', aliases: ['casos de uso'] },
  { name: 'UML', aliases: ['uml'] },
  { name: 'Soporte de aplicaciones', aliases: ['soporte de aplicaciones', 'application support'] },
  { name: 'Gestión de tickets', aliases: ['gestión de tickets', 'gestion de tickets', 'ticketing'] },
  { name: 'Datos', aliases: ['datos', 'data'] },
  { name: 'QA manual', aliases: ['qa manual', 'testing manual'] },
];

export const normalizeForMatching = (value: string) => value
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase('es')
  .replace(/[^a-z0-9+#.]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const escapedTerm = (value: string) => normalizeForMatching(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const textContainsTerm = (text: string, term: string) => {
  const normalizedTerm = escapedTerm(term);
  return Boolean(normalizedTerm)
    && new RegExp(`(^|\\s)${normalizedTerm}(?=\\s|[.]|$)`, 'u').test(normalizeForMatching(text));
};

export const findTechnology = (value: string) => TECHNOLOGY_TAXONOMY.find((taxon) => (
  taxon.aliases.some((alias) => textContainsTerm(value, alias))
));

export const findTechnologiesInText = (text: string) => TECHNOLOGY_TAXONOMY.filter((taxon) => (
  taxon.aliases.some((alias) => textContainsTerm(text, alias))
));
