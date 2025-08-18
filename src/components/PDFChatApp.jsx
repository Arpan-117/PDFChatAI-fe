import React, { useState, useRef, useEffect } from 'react';
import { Upload, Send, FileText, MessageSquare, ExternalLink, Loader2, AlertCircle, X, ZoomIn, ZoomOut, RotateCw } from 'lucide-react';

const PDFChatApp = () => {
  const [pdfFile, setPdfFile] = useState(null);
  const [pdfUrl, setPdfUrl] = useState(null);
  const [pdfId, setPdfId] = useState(null); // Store the backend-generated PDF ID
  const [messages, setMessages] = useState([]);
  const [inputMessage, setInputMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [pdfScale, setPdfScale] = useState(1);
  const [pdfRotation, setPdfRotation] = useState(0);
  const [error, setError] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [pdfDoc, setPdfDoc] = useState(null);
  const [pageRendering, setPageRendering] = useState(false);
  
  const fileInputRef = useRef(null);
  const pdfViewerRef = useRef(null);
  const chatEndRef = useRef(null);
  const canvasRef = useRef(null);

  const API_BASE_URL = 'https://pdfchatai-be.onrender.com/api';

  // Load PDF.js library
  useEffect(() => {
    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
    script.async = true;
    script.onload = () => {
      if (window.pdfjsLib) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      }
    };
    document.head.appendChild(script);

    return () => {
      document.head.removeChild(script);
    };
  }, []);

  // Load and render PDF
  const loadPDF = async (url) => {
    if (!window.pdfjsLib) {
      console.error('PDF.js not loaded');
      return;
    }

    try {
      const pdf = await window.pdfjsLib.getDocument(url).promise;
      setPdfDoc(pdf);
      setTotalPages(pdf.numPages);
      setCurrentPage(1);
      renderPage(pdf, 1);
    } catch (error) {
      console.error('Error loading PDF:', error);
      setError('Failed to load PDF for viewing');
    }
  };

  // Render specific page
  const renderPage = async (pdf, pageNum) => {
    if (!pdf || pageRendering) return;
    
    setPageRendering(true);
    
    try {
      const page = await pdf.getPage(pageNum);
      const canvas = canvasRef.current;
      const context = canvas.getContext('2d');

      // Calculate viewport with scale and rotation
      let viewport = page.getViewport({ scale: pdfScale, rotation: pdfRotation });
      
      canvas.height = viewport.height;
      canvas.width = viewport.width;

      // Render the page
      const renderContext = {
        canvasContext: context,
        viewport: viewport
      };

      await page.render(renderContext).promise;
      setCurrentPage(pageNum);
    } catch (error) {
      console.error('Error rendering page:', error);
    } finally {
      setPageRendering(false);
    }
  };

  const handleFileUpload = async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    if (file.type !== 'application/pdf') {
      setError('Please upload a PDF file');
      return;
    }

    if (file.size > 50 * 1024 * 1024) { // 50MB limit
      setError('File size too large. Please upload a file smaller than 50MB');
      return;
    }

    setError('');
    setIsUploading(true);
    setUploadProgress(0);

    try {
      const formData = new FormData();
      formData.append('pdf', file);

      const xhr = new XMLHttpRequest();

      xhr.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable) {
          const progress = Math.round((event.loaded / event.total) * 100);
          setUploadProgress(progress);
        }
      });

      xhr.addEventListener('load', () => {
        if (xhr.status === 200) {
          const response = JSON.parse(xhr.responseText);
          setPdfFile(file);
          const objectUrl = URL.createObjectURL(file);
          setPdfUrl(objectUrl);
          setPdfId(response.pdfId); // Store the backend-generated PDF ID
          setTotalPages(response.totalPages || 0);
          setCurrentPage(1);
          setMessages([]);
          
          // Load the PDF for viewing
          loadPDF(objectUrl);
        } else {
          setError('Upload failed. Please try again.');
        }
        setIsUploading(false);
      });

      xhr.addEventListener('error', () => {
        setError('Upload failed. Please check your connection and try again.');
        setIsUploading(false);
      });

      xhr.open('POST', `${API_BASE_URL}/upload-pdf`);
      xhr.send(formData);

    } catch (error) {
      console.error('Upload error:', error);
      setError('Upload failed. Please try again.');
      setIsUploading(false);
    }
  };

  const handleSendMessage = async () => {
    if (!inputMessage.trim() || !pdfFile || !pdfId || isLoading) return;

    const userMessage = {
      id: Date.now(),
      type: 'user',
      text: inputMessage,
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMessage]);
    const currentInput = inputMessage;
    setInputMessage('');
    setIsLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: currentInput,
          pdfId: pdfId, // Use the backend-generated PDF ID
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to get response');
      }

      const data = await response.json();

      const aiMessage = {
        id: Date.now() + 1,
        type: 'ai',
        text: data.response,
        citations: data.citations || [],
        timestamp: new Date()
      };

      setMessages(prev => [...prev, aiMessage]);
    } catch (error) {
      console.error('Chat error:', error);
      const errorMessage = {
        id: Date.now() + 1,
        type: 'ai',
        text: 'Sorry, I encountered an error while processing your request. Please try again.',
        timestamp: new Date()
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const navigateToPage = (page) => {
    const newPage = Math.max(1, Math.min(page, totalPages));
    if (newPage !== currentPage && pdfDoc) {
      renderPage(pdfDoc, newPage);
    }
    
    // Scroll to top of PDF viewer when changing pages
    if (pdfViewerRef.current) {
      pdfViewerRef.current.scrollTop = 0;
    }
  };

  const handleCitationClick = (page) => {
    navigateToPage(page);
    
    // Visual feedback for citation click
    if (pdfViewerRef.current) {
      pdfViewerRef.current.style.border = '3px solid #3b82f6';
      setTimeout(() => {
        if (pdfViewerRef.current) {
          pdfViewerRef.current.style.border = '1px solid #e5e7eb';
        }
      }, 1000);
    }
  };

  const resetPDF = async () => {
    try {
      // Call API to cleanup uploaded file if needed
      if (pdfId) {
        await fetch(`${API_BASE_URL}/cleanup-pdf`, {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            pdfId: pdfId // Use the correct PDF ID
          }),
        });
      }
    } catch (error) {
      console.error('Cleanup error:', error);
    }

    // Reset state
    setPdfFile(null);
    setPdfId(null); // Reset the PDF ID
    setPdfDoc(null); // Reset PDF document
    if (pdfUrl) {
      URL.revokeObjectURL(pdfUrl);
    }
    setPdfUrl(null);
    setMessages([]);
    setCurrentPage(1);
    setTotalPages(0);
    setPdfScale(1);
    setPdfRotation(0);
    setUploadProgress(0);
    setError('');
  };

  // Handle scale changes
  useEffect(() => {
    if (pdfDoc && currentPage) {
      renderPage(pdfDoc, currentPage);
    }
  }, [pdfScale, pdfRotation]);

  useEffect(() => {
    // Auto-scroll to bottom of chat
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    // Cleanup on component unmount
    return () => {
      if (pdfUrl) {
        URL.revokeObjectURL(pdfUrl);
      }
    };
  }, [pdfUrl]);

  return (
    <div className="h-screen bg-gray-50 flex flex-col">
      {/* Header */}
      <div className="bg-white shadow-sm border-b px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <FileText className="w-8 h-8 text-blue-600" />
            <h1 className="text-2xl font-bold text-gray-900">PDF Chat Assistant</h1>
          </div>
          {pdfFile && (
            <button
              onClick={resetPDF}
              className="flex items-center space-x-2 px-4 py-2 bg-red-100 text-red-700 rounded-lg hover:bg-red-200 transition-colors"
            >
              <X className="w-4 h-4" />
              <span>Clear PDF</span>
            </button>
          )}
        </div>
      </div>

      {/* Error Display */}
      {error && (
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 mx-6 mt-4 rounded flex items-center">
          <AlertCircle className="w-5 h-5 mr-2" />
          <span>{error}</span>
          <button 
            onClick={() => setError('')}
            className="ml-auto hover:text-red-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="flex-1 flex overflow-hidden">
        {/* PDF Upload/Viewer Section */}
        <div className="w-1/2 bg-white border-r flex flex-col">
          {!pdfFile ? (
            <div className="flex-1 flex items-center justify-center p-8">
              <div className="text-center">
                <div
                  className={`border-2 border-dashed border-gray-300 rounded-lg p-12 hover:border-blue-400 transition-colors cursor-pointer ${
                    isUploading ? 'pointer-events-none opacity-50' : ''
                  }`}
                  onClick={() => !isUploading && fileInputRef.current?.click()}
                >
                  <Upload className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-xl font-semibold text-gray-700 mb-2">
                    {isUploading ? 'Uploading...' : 'Upload PDF Document'}
                  </h3>
                  <p className="text-gray-500 mb-4">
                    {isUploading 
                      ? `Uploading... ${uploadProgress}%`
                      : 'Click to browse or drag and drop your PDF file here'
                    }
                  </p>
                  {isUploading && (
                    <div className="w-64 bg-gray-200 rounded-full h-2 mx-auto mb-4">
                      <div 
                        className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                        style={{ width: `${uploadProgress}%` }}
                      ></div>
                    </div>
                  )}
                  <p className="text-sm text-gray-400">Maximum file size: 50MB</p>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf"
                  onChange={handleFileUpload}
                  disabled={isUploading}
                  className="hidden"
                />
              </div>
            </div>
          ) : (
            <>
              {/* PDF Controls */}
              <div className="bg-gray-100 px-4 py-3 border-b flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <span className="text-sm font-medium text-gray-700 truncate max-w-64">
                    {pdfFile.name}
                  </span>
                </div>
                
                <div className="flex items-center space-x-2">
                  <button
                    onClick={() => setPdfScale(Math.max(0.5, pdfScale - 0.1))}
                    className="p-1 hover:bg-gray-200 rounded"
                    title="Zoom Out"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <span className="text-sm text-gray-600 min-w-12 text-center">
                    {Math.round(pdfScale * 100)}%
                  </span>
                  <button
                    onClick={() => setPdfScale(Math.min(2, pdfScale + 0.1))}
                    className="p-1 hover:bg-gray-200 rounded"
                    title="Zoom In"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setPdfRotation((pdfRotation + 90) % 360)}
                    className="p-1 hover:bg-gray-200 rounded ml-2"
                    title="Rotate"
                  >
                    <RotateCw className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* PDF Viewer */}
              <div className="flex-1 overflow-auto bg-gray-100 p-4">
                <div
                  ref={pdfViewerRef}
                  className="bg-white border rounded-lg shadow-sm mx-auto transition-all duration-200 flex justify-center items-start"
                  style={{
                    minHeight: '600px'
                  }}
                >
                  {pdfDoc ? (
                    <div className="relative">
                      <canvas
                        ref={canvasRef}
                        className="max-w-full h-auto shadow-lg"
                        style={{
                          transform: `scale(${pdfScale})`,
                          transformOrigin: 'top center'
                        }}
                      />
                      {pageRendering && (
                        <div className="absolute inset-0 bg-white bg-opacity-75 flex items-center justify-center">
                          <div className="flex items-center space-x-2">
                            <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                            <span className="text-gray-600">Rendering page...</span>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : pdfUrl ? (
                    <div className="flex items-center justify-center h-full">
                      <div className="text-center">
                        <Loader2 className="w-12 h-12 text-blue-600 mx-auto mb-4 animate-spin" />
                        <p className="text-gray-600">Loading PDF viewer...</p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center h-full">
                      <div className="text-center">
                        <FileText className="w-24 h-24 text-gray-300 mx-auto mb-4" />
                        <p className="text-gray-600 mb-2">PDF Viewer</p>
                        <p className="text-sm text-gray-500">
                          Your PDF will appear here once uploaded
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Page Navigation */}
              {totalPages > 0 && (
                <div className="bg-gray-100 px-4 py-3 border-t flex items-center justify-between">
                  <button
                    onClick={() => navigateToPage(currentPage - 1)}
                    disabled={currentPage <= 1}
                    className="px-3 py-1 bg-white border rounded hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    Previous
                  </button>
                  
                  <div className="flex items-center space-x-2">
                    <input
                      type="number"
                      min="1"
                      max={totalPages}
                      value={currentPage}
                      onChange={(e) => {
                        const page = parseInt(e.target.value);
                        if (!isNaN(page)) {
                          navigateToPage(page);
                        }
                      }}
                      className="w-16 px-2 py-1 text-center border rounded text-sm"
                    />
                    <span className="text-sm text-gray-600">of {totalPages}</span>
                  </div>
                  
                  <button
                    onClick={() => navigateToPage(currentPage + 1)}
                    disabled={currentPage >= totalPages}
                    className="px-3 py-1 bg-white border rounded hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Chat Section */}
        <div className="w-1/2 flex flex-col">
          {/* Chat Header */}
          <div className="bg-white px-6 py-4 border-b">
            <div className="flex items-center space-x-3">
              <MessageSquare className="w-6 h-6 text-blue-600" />
              <h2 className="text-lg font-semibold text-gray-900">Chat with Document</h2>
            </div>
            {!pdfFile && (
              <p className="text-sm text-gray-500 mt-2">Upload a PDF to start chatting</p>
            )}
          </div>

          {/* Messages Area */}
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {messages.length === 0 && pdfFile && (
              <div className="text-center text-gray-500 py-8">
                <MessageSquare className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <p className="text-lg font-medium mb-2">Ready to chat!</p>
                <p>Ask me anything about your PDF document.</p>
              </div>
            )}

            {messages.map((message) => (
              <div
                key={message.id}
                className={`flex ${message.type === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-3/4 rounded-lg px-4 py-3 ${
                    message.type === 'user'
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-100 text-gray-900'
                  }`}
                >
                  <p className="text-sm leading-relaxed whitespace-pre-wrap">{message.text}</p>
                  
                  {message.citations && message.citations.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-gray-200 space-y-2">
                      <p className="text-xs font-medium text-gray-600">Citations:</p>
                      <div className="flex flex-wrap gap-2">
                        {message.citations.map((citation, index) => (
                          <button
                            key={index}
                            onClick={() => handleCitationClick(citation.page)}
                            className="inline-flex items-center space-x-1 px-2 py-1 bg-blue-100 text-blue-700 rounded-md text-xs hover:bg-blue-200 transition-colors"
                            title={citation.text || `Go to page ${citation.page}`}
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Page {citation.page}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  
                  <p className="text-xs opacity-70 mt-2">
                    {message.timestamp.toLocaleTimeString()}
                  </p>
                </div>
              </div>
            ))}

            {isLoading && (
              <div className="flex justify-start">
                <div className="bg-gray-100 rounded-lg px-4 py-3">
                  <div className="flex items-center space-x-2">
                    <Loader2 className="w-4 h-4 animate-spin text-gray-600" />
                    <span className="text-sm text-gray-600">Analyzing document...</span>
                  </div>
                </div>
              </div>
            )}
            
            <div ref={chatEndRef} />
          </div>

          {/* Message Input */}
          <div className="bg-white border-t px-6 py-4">
            <div className="flex space-x-3">
              <textarea
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder={
                  !pdfFile 
                    ? "Upload a PDF first" 
                    : isLoading 
                    ? "Processing..." 
                    : !pdfId
                    ? "PDF still uploading..."
                    : "Ask a question about your document..."
                }
                disabled={!pdfFile || !pdfId || isLoading}
                className="flex-1 resize-none border border-gray-300 rounded-lg px-4 py-3 focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-100 disabled:cursor-not-allowed transition-colors"
                rows={2}
              />
              <button
                onClick={handleSendMessage}
                disabled={!pdfFile || !pdfId || !inputMessage.trim() || isLoading}
                className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors flex items-center space-x-2"
              >
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>{isLoading ? 'Sending...' : 'Send'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PDFChatApp;