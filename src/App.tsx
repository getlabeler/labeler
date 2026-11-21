// import { useState } from 'react'
// import reactLogo from './assets/react.svg'
// import viteLogo from '/vite.svg'
import './App.css'
import { Header } from './components/Header'
import { LabelList } from './components/LabelList'
import { useState } from 'react'

function App() {
  const [labels, setLabels] = useState([
    { id: '1', name: 'Bug' },
    { id: '2', name: 'Feature' },
    { id: '3', name: 'Documentation' },
  ])

  const handleEdit = (_id: string) => {
    // TODO: Implement edit logic
  }

  const handleClone = (id: string) => {
    const label = labels.find((l) => l.id === id)
    if (label) {
      setLabels([...labels, { id: crypto.randomUUID(), name: `${label.name} (copy)` }])
    }
  }

  const handleDelete = (id: string) => {
    setLabels(labels.filter((l) => l.id !== id))
  }

  return (
    <>
      <Header />
      <LabelList labels={labels} onEdit={handleEdit} onClone={handleClone} onDelete={handleDelete} />
    </>
  )
}

export default App
