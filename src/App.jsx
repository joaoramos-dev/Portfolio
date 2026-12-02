import React, { useEffect, useState } from 'react'
import DeskScene from './components/DeskScene.jsx'

function getLanguage() {
  const preferences = navigator.languages?.length ? navigator.languages : [navigator.language]
  return preferences.some((language) => language?.toLowerCase().startsWith('en')) ? 'en' : 'pt-BR'
}

export default function App() {
  const [language] = useState(getLanguage)

  useEffect(() => {
    document.documentElement.lang = language
    document.title = language === 'en' ? 'Portfolio' : 'Portfólio'
    document.querySelector('meta[name="description"]')?.setAttribute('content', language === 'en'
      ? 'An interactive 3D portfolio — a space to explore work, projects, and ideas.'
      : 'Um portfólio interativo em 3D — um espaço para explorar trabalho, projetos e ideias.')
  }, [language])

  return <main className="experience"><DeskScene language={language} /></main>
}
