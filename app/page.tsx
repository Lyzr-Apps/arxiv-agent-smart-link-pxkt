'use client'

import React, { useState, useRef, useEffect, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import {
  FiSend,
  FiPlus,
  FiMessageSquare,
  FiExternalLink,
  FiFileText,
  FiChevronDown,
  FiChevronUp,
  FiSearch,
  FiBookOpen,
  FiClock,
  FiTrash2,
  FiMenu,
  FiX,
} from 'react-icons/fi'

// --- Types ---

interface Paper {
  title: string
  authors: string
  date: string
  abstract: string
  arxiv_url: string
  pdf_url: string
  categories: string
}

interface Message {
  id: string
  role: 'user' | 'agent'
  content: string
  papers?: Paper[]
  categoriesInfo?: string
  timestamp: number
}

interface Conversation {
  id: string
  title: string
  messages: Message[]
  sessionId: string
  createdAt: number
}

// --- Constants ---

const AGENT_ID = '699806010059d16ea7f1a840'

const SUGGESTED_QUERIES = [
  'Latest papers in NLP',
  'Search quantum computing advances',
  "Today's cs.AI updates",
  'Browse ArXiv categories',
  'Transformer architectures survey',
]

const SAMPLE_PAPERS: Paper[] = [
  {
    title: 'Attention Is All You Need: Revisiting Transformer Architectures for Long-Range Dependencies',
    authors: 'J. Chen, M. Li, S. Patel, R. Kumar',
    date: '2025-01-15',
    abstract: 'We present a comprehensive study of transformer architectures designed to handle long-range dependencies more efficiently. Our approach introduces a novel sparse attention mechanism that reduces computational complexity from O(n^2) to O(n log n) while maintaining comparable performance on standard benchmarks. We evaluate our method on machine translation, document summarization, and long-form question answering tasks, demonstrating significant improvements in both speed and memory efficiency.',
    arxiv_url: 'https://arxiv.org/abs/2501.00001',
    pdf_url: 'https://arxiv.org/pdf/2501.00001',
    categories: 'cs.CL, cs.AI, cs.LG',
  },
  {
    title: 'Quantum Error Correction with Topological Codes: A Practical Framework',
    authors: 'A. Nakamura, E. Dubois, P. Okonkwo',
    date: '2025-01-12',
    abstract: 'This paper presents a practical framework for implementing quantum error correction using topological codes on near-term quantum devices. We introduce a novel decoding algorithm that achieves a logical error rate below the fault-tolerance threshold with significantly fewer physical qubits than previous approaches. Our experimental results on a 72-qubit superconducting processor demonstrate the viability of this approach for real-world quantum computing applications.',
    arxiv_url: 'https://arxiv.org/abs/2501.00002',
    pdf_url: 'https://arxiv.org/pdf/2501.00002',
    categories: 'quant-ph, cs.IT',
  },
  {
    title: 'Self-Supervised Learning for Medical Image Analysis: A Survey and Benchmark',
    authors: 'L. Zhang, K. Anderson, F. Rossi, H. Yamamoto',
    date: '2025-01-10',
    abstract: 'We provide a comprehensive survey of self-supervised learning methods applied to medical image analysis, covering over 150 recent publications. We establish a standardized benchmark across five medical imaging modalities including radiology, pathology, and ophthalmology. Our analysis reveals that contrastive learning approaches consistently outperform generative methods, while vision transformers show particular promise for volumetric medical data.',
    arxiv_url: 'https://arxiv.org/abs/2501.00003',
    pdf_url: 'https://arxiv.org/pdf/2501.00003',
    categories: 'cs.CV, cs.AI, eess.IV',
  },
]

// --- Utilities ---

function generateId() {
  return Math.random().toString(36).substring(2, 15) + Date.now().toString(36)
}

function generateSessionId() {
  return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
}

function truncateText(text: string, maxLen: number): string {
  if (!text || text.length <= maxLen) return text || ''
  return text.substring(0, maxLen) + '...'
}

function formatTimestamp(ts: number): string {
  const d = new Date(ts)
  const hours = d.getHours()
  const minutes = d.getMinutes().toString().padStart(2, '0')
  const ampm = hours >= 12 ? 'PM' : 'AM'
  const displayHours = hours % 12 || 12
  return `${displayHours}:${minutes} ${ampm}`
}

// --- Markdown Renderer ---

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-semibold text-sm mt-3 mb-1 font-serif">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-semibold text-base mt-3 mb-1 font-serif">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-bold text-lg mt-4 mb-2 font-serif">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm leading-relaxed">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm leading-relaxed">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm leading-relaxed">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

// --- Error Boundary ---

class PageErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2 font-serif">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-primary text-primary-foreground text-sm"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// --- Paper Card ---

function PaperCard({ paper }: { paper: Paper }) {
  const [expanded, setExpanded] = useState(false)
  const abstractText = paper?.abstract ?? ''
  const shouldTruncate = abstractText.length > 200

  return (
    <div className="border border-border bg-card p-5 mb-3 transition-all duration-200 hover:border-foreground/20">
      <h3 className="font-serif font-bold text-base leading-snug mb-2" style={{ letterSpacing: '-0.02em' }}>
        {paper?.title ?? 'Untitled'}
      </h3>

      <p className="text-muted-foreground text-xs mb-2 leading-relaxed" style={{ letterSpacing: '-0.01em' }}>
        {paper?.authors ?? 'Unknown authors'}
      </p>

      <div className="flex flex-wrap items-center gap-2 mb-3">
        {paper?.date && (
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <FiClock className="w-3 h-3" />
            {paper.date}
          </span>
        )}
        {paper?.categories &&
          paper.categories.split(',').map((cat, idx) => (
            <Badge
              key={idx}
              variant="secondary"
              className="text-[10px] font-mono uppercase tracking-wider px-2 py-0"
            >
              {cat.trim()}
            </Badge>
          ))}
      </div>

      {abstractText && (
        <div className="mb-3">
          <p className="text-sm text-foreground/80 leading-relaxed" style={{ lineHeight: '1.7' }}>
            {expanded || !shouldTruncate ? abstractText : truncateText(abstractText, 200)}
          </p>
          {shouldTruncate && (
            <button
              onClick={() => setExpanded(!expanded)}
              className="flex items-center gap-1 text-xs mt-1.5 text-muted-foreground hover:text-foreground transition-colors"
            >
              {expanded ? (
                <>
                  <FiChevronUp className="w-3 h-3" /> Show less
                </>
              ) : (
                <>
                  <FiChevronDown className="w-3 h-3" /> Read more
                </>
              )}
            </button>
          )}
        </div>
      )}

      <div className="flex items-center gap-3">
        {paper?.pdf_url && (
          <a
            href={paper.pdf_url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-xs font-medium text-foreground hover:text-accent transition-colors border border-border px-3 py-1.5 hover:border-foreground/30"
          >
            <FiFileText className="w-3.5 h-3.5" />
            View PDF
          </a>
        )}
        {paper?.arxiv_url && (
          <a
            href={paper.arxiv_url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-xs font-medium text-foreground hover:text-accent transition-colors border border-border px-3 py-1.5 hover:border-foreground/30"
          >
            <FiExternalLink className="w-3.5 h-3.5" />
            View on ArXiv
          </a>
        )}
      </div>
    </div>
  )
}

// --- Loading Skeleton ---

function LoadingIndicator() {
  return (
    <div className="flex items-start gap-3 max-w-2xl">
      <div className="w-7 h-7 bg-secondary flex items-center justify-center flex-shrink-0 mt-0.5">
        <FiBookOpen className="w-3.5 h-3.5 text-secondary-foreground" />
      </div>
      <div className="flex-1 space-y-4">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Searching ArXiv</span>
          <span className="flex gap-1">
            <span className="w-1.5 h-1.5 bg-muted-foreground/50 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
            <span className="w-1.5 h-1.5 bg-muted-foreground/50 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
            <span className="w-1.5 h-1.5 bg-muted-foreground/50 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
          </span>
        </div>
        <div className="space-y-3">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      </div>
    </div>
  )
}

// --- Welcome Screen ---

function WelcomeScreen({
  onSuggestedQuery,
}: {
  onSuggestedQuery: (q: string) => void
}) {
  return (
    <div className="flex flex-col items-center justify-center h-full px-6 py-20">
      <div className="max-w-lg text-center">
        <div className="w-14 h-14 bg-primary text-primary-foreground flex items-center justify-center mx-auto mb-6">
          <FiBookOpen className="w-7 h-7" />
        </div>
        <h1 className="font-serif font-bold text-3xl mb-3" style={{ letterSpacing: '-0.02em' }}>
          ArXiv Research Agent
        </h1>
        <p className="text-muted-foreground text-sm mb-8 max-w-md mx-auto" style={{ lineHeight: '1.7' }}>
          Search, discover, and analyze scientific papers from ArXiv.
          Ask about any research topic and get structured results with summaries.
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {SUGGESTED_QUERIES.map((query) => (
            <button
              key={query}
              onClick={() => onSuggestedQuery(query)}
              className="border border-border px-4 py-2 text-sm text-foreground hover:bg-secondary hover:border-foreground/20 transition-all duration-200"
              style={{ letterSpacing: '-0.01em' }}
            >
              <FiSearch className="w-3 h-3 inline mr-1.5 opacity-50" />
              {query}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

// --- Agent Message ---

function AgentMessage({ message }: { message: Message }) {
  const papers = Array.isArray(message?.papers) ? message.papers : []
  const categoriesInfo = message?.categoriesInfo ?? ''
  const content = message?.content ?? ''

  return (
    <div className="flex items-start gap-3 max-w-2xl">
      <div className="w-7 h-7 bg-secondary flex items-center justify-center flex-shrink-0 mt-0.5">
        <FiBookOpen className="w-3.5 h-3.5 text-secondary-foreground" />
      </div>
      <div className="flex-1 min-w-0">
        {content && (
          <div className="mb-3">
            {renderMarkdown(content)}
          </div>
        )}

        {categoriesInfo && (
          <div className="border border-border bg-secondary/50 p-4 mb-3">
            <h4 className="font-serif font-semibold text-sm mb-2">Categories</h4>
            {renderMarkdown(categoriesInfo)}
          </div>
        )}

        {papers.length > 0 && (
          <div className="mt-2">
            <p className="text-xs text-muted-foreground uppercase tracking-wider font-medium mb-3">
              {papers.length} {papers.length === 1 ? 'paper' : 'papers'} found
            </p>
            {papers.map((paper, idx) => (
              <PaperCard key={idx} paper={paper} />
            ))}
          </div>
        )}

        <span className="text-[10px] text-muted-foreground mt-2 block">
          {formatTimestamp(message?.timestamp ?? Date.now())}
        </span>
      </div>
    </div>
  )
}

// --- User Message ---

function UserMessage({ message }: { message: Message }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-md">
        <div className="bg-primary text-primary-foreground px-4 py-2.5">
          <p className="text-sm leading-relaxed">{message?.content ?? ''}</p>
        </div>
        <span className="text-[10px] text-muted-foreground mt-1 block text-right">
          {formatTimestamp(message?.timestamp ?? Date.now())}
        </span>
      </div>
    </div>
  )
}

// --- Sidebar Conversation Item ---

function ConversationItem({
  conversation,
  isActive,
  onClick,
  onDelete,
}: {
  conversation: Conversation
  isActive: boolean
  onClick: () => void
  onDelete: () => void
}) {
  return (
    <div
      className={`group flex items-center gap-2 px-3 py-2.5 cursor-pointer transition-all duration-150 ${isActive ? 'bg-secondary border-l-2 border-foreground' : 'hover:bg-secondary/50 border-l-2 border-transparent'}`}
      onClick={onClick}
    >
      <FiMessageSquare className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
      <span className="text-sm truncate flex-1" style={{ letterSpacing: '-0.01em' }}>
        {conversation?.title ?? 'New conversation'}
      </span>
      <button
        onClick={(e) => {
          e.stopPropagation()
          onDelete()
        }}
        className="opacity-0 group-hover:opacity-100 transition-opacity p-1 hover:text-accent"
        aria-label="Delete conversation"
      >
        <FiTrash2 className="w-3 h-3" />
      </button>
    </div>
  )
}

// --- Agent Info Footer ---

function AgentInfoFooter({ activeAgentId }: { activeAgentId: string | null }) {
  return (
    <div className="border-t border-border p-4">
      <div className="flex items-center gap-2">
        <div className={`w-2 h-2 rounded-full ${activeAgentId ? 'bg-green-500 animate-pulse' : 'bg-muted-foreground/30'}`} />
        <span className="text-xs text-muted-foreground">ArXiv Research Agent</span>
      </div>
      <p className="text-[10px] text-muted-foreground/60 mt-1 font-mono">{AGENT_ID}</p>
    </div>
  )
}

// ============================
// Main Page
// ============================

export default function Page() {
  // --- State ---
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null)
  const [inputValue, setInputValue] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [showSampleData, setShowSampleData] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // --- Derived ---
  const activeConversation = conversations.find((c) => c.id === activeConversationId) ?? null

  // --- Sample data effect ---
  const sampleIdRef = useRef<string | null>(null)

  useEffect(() => {
    if (showSampleData && conversations.length === 0) {
      const sampleId = generateId()
      sampleIdRef.current = sampleId
      const sampleConv: Conversation = {
        id: sampleId,
        title: 'Latest papers in NLP',
        sessionId: generateSessionId(),
        createdAt: Date.now() - 300000,
        messages: [
          {
            id: generateId(),
            role: 'user',
            content: 'Latest papers in NLP',
            timestamp: Date.now() - 300000,
          },
          {
            id: generateId(),
            role: 'agent',
            content: 'Here are the latest papers in Natural Language Processing from ArXiv. These papers cover a range of topics including transformer architectures, language model fine-tuning, and multilingual NLP.',
            papers: SAMPLE_PAPERS,
            categoriesInfo: '',
            timestamp: Date.now() - 290000,
          },
        ],
      }
      setConversations([sampleConv])
      setActiveConversationId(sampleConv.id)
    }
    if (!showSampleData && sampleIdRef.current) {
      setConversations((prev) => prev.filter((c) => c.id !== sampleIdRef.current))
      if (activeConversationId === sampleIdRef.current) {
        setActiveConversationId(null)
      }
      sampleIdRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showSampleData])

  // --- Auto-scroll ---
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [activeConversation?.messages?.length, isLoading])

  // --- Handlers ---

  const createNewConversation = useCallback(() => {
    const newConv: Conversation = {
      id: generateId(),
      title: 'New conversation',
      sessionId: generateSessionId(),
      createdAt: Date.now(),
      messages: [],
    }
    setConversations((prev) => [newConv, ...prev])
    setActiveConversationId(newConv.id)
    setInputValue('')
    setSidebarOpen(false)
    setTimeout(() => inputRef.current?.focus(), 100)
  }, [])

  const deleteConversation = useCallback(
    (id: string) => {
      setConversations((prev) => prev.filter((c) => c.id !== id))
      if (activeConversationId === id) {
        setActiveConversationId(null)
      }
    },
    [activeConversationId]
  )

  const handleSend = useCallback(
    async (messageText?: string) => {
      const text = (messageText ?? inputValue).trim()
      if (!text || isLoading) return

      let convId = activeConversationId
      let sessionId = activeConversation?.sessionId ?? ''

      // Create new conversation if none active
      if (!convId) {
        const newConv: Conversation = {
          id: generateId(),
          title: truncateText(text, 40),
          sessionId: generateSessionId(),
          createdAt: Date.now(),
          messages: [],
        }
        convId = newConv.id
        sessionId = newConv.sessionId
        setConversations((prev) => [newConv, ...prev])
        setActiveConversationId(convId)
      }

      // Update conversation title if first message
      const targetConvId = convId
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id === targetConvId && c.messages.length === 0) {
            return { ...c, title: truncateText(text, 40) }
          }
          return c
        })
      )

      // Add user message
      const userMsg: Message = {
        id: generateId(),
        role: 'user',
        content: text,
        timestamp: Date.now(),
      }

      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetConvId ? { ...c, messages: [...c.messages, userMsg] } : c
        )
      )
      setInputValue('')
      setIsLoading(true)
      setActiveAgentId(AGENT_ID)
      setSidebarOpen(false)

      try {
        const result = await callAIAgent(text, AGENT_ID, {
          session_id: sessionId,
        })

        let responseContent = ''
        let papers: Paper[] = []
        let categoriesInfo = ''

        if (result?.success) {
          const data = result?.response?.result
          responseContent = data?.message || result?.response?.message || ''
          papers = Array.isArray(data?.papers) ? data.papers : []
          categoriesInfo = data?.categories_info || ''

          // If no structured data, try extracting any text
          if (!responseContent && !papers.length && !categoriesInfo) {
            responseContent =
              result?.response?.message ||
              (typeof result?.response?.result === 'string'
                ? result.response.result
                : 'I processed your request but received no structured results.')
          }
        } else {
          responseContent =
            result?.error || result?.response?.message || 'Something went wrong. Please try again.'
        }

        const agentMsg: Message = {
          id: generateId(),
          role: 'agent',
          content: responseContent,
          papers,
          categoriesInfo,
          timestamp: Date.now(),
        }

        setConversations((prev) =>
          prev.map((c) =>
            c.id === targetConvId ? { ...c, messages: [...c.messages, agentMsg] } : c
          )
        )
      } catch {
        const errorMsg: Message = {
          id: generateId(),
          role: 'agent',
          content: 'A network error occurred. Please check your connection and try again.',
          timestamp: Date.now(),
        }
        setConversations((prev) =>
          prev.map((c) =>
            c.id === targetConvId ? { ...c, messages: [...c.messages, errorMsg] } : c
          )
        )
      } finally {
        setIsLoading(false)
        setActiveAgentId(null)
      }
    },
    [inputValue, isLoading, activeConversationId, activeConversation?.sessionId]
  )

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const handleSuggestedQuery = (query: string) => {
    handleSend(query)
  }

  const messages = activeConversation?.messages ?? []

  return (
    <PageErrorBoundary>
      <div className="min-h-screen h-screen flex bg-background text-foreground overflow-hidden">
        {/* Mobile sidebar overlay */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 bg-black/20 z-30 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Sidebar */}
        <aside
          className={`fixed lg:relative z-40 lg:z-auto flex flex-col h-full w-72 bg-card border-r border-border transition-transform duration-200 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
        >
          {/* Sidebar Header */}
          <div className="p-5 border-b border-border">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 bg-primary text-primary-foreground flex items-center justify-center">
                  <FiBookOpen className="w-4 h-4" />
                </div>
                <h1 className="font-serif font-bold text-lg" style={{ letterSpacing: '-0.02em' }}>
                  ArXiv
                </h1>
              </div>
              <button
                onClick={() => setSidebarOpen(false)}
                className="lg:hidden p-1 text-muted-foreground hover:text-foreground"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>
            <Button
              onClick={createNewConversation}
              className="w-full justify-start gap-2 bg-secondary text-secondary-foreground hover:bg-muted"
              variant="secondary"
            >
              <FiPlus className="w-4 h-4" />
              New Chat
            </Button>
          </div>

          {/* Conversation List */}
          <ScrollArea className="flex-1">
            <div className="py-2">
              {conversations.length === 0 ? (
                <p className="text-xs text-muted-foreground px-4 py-6 text-center" style={{ lineHeight: '1.7' }}>
                  No conversations yet. Start a new chat to search ArXiv.
                </p>
              ) : (
                conversations.map((conv) => (
                  <ConversationItem
                    key={conv.id}
                    conversation={conv}
                    isActive={conv.id === activeConversationId}
                    onClick={() => {
                      setActiveConversationId(conv.id)
                      setSidebarOpen(false)
                    }}
                    onDelete={() => deleteConversation(conv.id)}
                  />
                ))
              )}
            </div>
          </ScrollArea>

          {/* Sample Data Toggle */}
          <div className="border-t border-border p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Sample Data</span>
              <Switch
                checked={showSampleData}
                onCheckedChange={setShowSampleData}
              />
            </div>
          </div>

          {/* Agent Info */}
          <AgentInfoFooter activeAgentId={activeAgentId} />
        </aside>

        {/* Main Chat Area */}
        <main className="flex-1 flex flex-col h-full min-w-0">
          {/* Chat Header */}
          <header className="flex items-center gap-3 px-5 py-3 border-b border-border bg-card">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1 text-muted-foreground hover:text-foreground"
            >
              <FiMenu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2">
              <FiSearch className="w-4 h-4 text-muted-foreground" />
              <h2 className="font-serif font-semibold text-sm" style={{ letterSpacing: '-0.01em' }}>
                {activeConversation?.title ?? 'ArXiv Research Agent'}
              </h2>
            </div>
            {activeAgentId && (
              <Badge variant="outline" className="ml-auto text-[10px] font-mono animate-pulse">
                Searching...
              </Badge>
            )}
          </header>

          {/* Messages Area */}
          <div className="flex-1 overflow-y-auto">
            {messages.length === 0 && !isLoading ? (
              <WelcomeScreen onSuggestedQuery={handleSuggestedQuery} />
            ) : (
              <div className="max-w-3xl mx-auto px-5 py-6 space-y-6">
                {messages.map((msg) =>
                  msg.role === 'user' ? (
                    <UserMessage key={msg.id} message={msg} />
                  ) : (
                    <AgentMessage key={msg.id} message={msg} />
                  )
                )}
                {isLoading && <LoadingIndicator />}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          {/* Input Bar */}
          <div className="border-t border-border bg-card p-4">
            <div className="max-w-3xl mx-auto flex items-center gap-3">
              <Input
                ref={inputRef}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask about any research topic..."
                disabled={isLoading}
                className="flex-1 text-sm bg-background border-border focus-visible:ring-1 focus-visible:ring-ring"
              />
              <Button
                onClick={() => handleSend()}
                disabled={isLoading || !inputValue.trim()}
                className="px-4"
              >
                <FiSend className="w-4 h-4" />
              </Button>
            </div>
            <p className="text-[10px] text-muted-foreground text-center mt-2 max-w-3xl mx-auto">
              Searches ArXiv for academic papers. Results may vary based on query specificity.
            </p>
          </div>
        </main>
      </div>
    </PageErrorBoundary>
  )
}
