import type { CVData } from '../types/resume';

export const initialData: CVData = {
  layout: 'standard',
  personalInfo: {
    name: 'Nombre Apellido',
    title: 'Rol profesional | Especialidad principal',
    email: 'nombre.apellido@example.com',
    phone: '+54 11 0000 0000',
    location: 'Buenos Aires, Argentina',
    linkedin: 'linkedin.com/in/tu-perfil',
    github: 'github.com/tu-usuario',
    website: '',
    profileImage: '',
  },
  summary:
    'Perfil profesional breve orientado al puesto objetivo. Resume experiencia, formación, fortalezas y motivación sin incluir afirmaciones que no puedan verificarse.',
  experience: [
    {
      id: 'experience-example',
      company: 'Empresa Ejemplo',
      role: 'Rol actual o más reciente',
      startDate: 'Mes Año',
      endDate: 'Presente',
      location: 'Ciudad',
      description: '- Responsabilidad o logro relevante.\n- Proceso, herramienta o resultado verificable.',
    },
  ],
  education: [
    {
      id: 'education-example',
      institution: 'Institución Educativa',
      degree: 'Carrera o titulación',
      startDate: 'Año',
      endDate: 'Año o Presente',
      location: 'Ciudad',
      description: 'Estado académico o información relevante.',
    },
  ],
  courses: [],
  projects: [
    {
      id: 'project-example',
      name: 'Proyecto Técnico',
      role: 'Tecnologías principales',
      startDate: '',
      endDate: '',
      url: 'github.com/tu-usuario/proyecto',
      description: '- Problema resuelto y alcance.\n- Aporte personal, arquitectura o resultado.',
    },
  ],
  skills: [
    { id: 'skill-1', name: 'Competencia principal' },
    { id: 'skill-2', name: 'Herramienta relevante' },
    { id: 'skill-3', name: 'Metodología' },
  ],
  languages: [
    { id: 'language-example', name: 'Idioma', level: 'Nivel' },
  ],
};
