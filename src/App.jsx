import { useState } from 'react'
// import reactLogo from './assets/react.svg'
// import viteLogo from '/vite.svg'
import './App.css'
import PDFChatApp from './components/PDFChatApp';

function App() {
  const [parsedData, setParsedData] = useState(null);

  return (
    <>
      <PDFChatApp />
      {/* {!parsedData ? (
        <Upload onFileParsed={setParsedData} />
      ) : (
        <ChatScreen {...parsedData} />
      )} */}
    </>
  )
}

export default App
