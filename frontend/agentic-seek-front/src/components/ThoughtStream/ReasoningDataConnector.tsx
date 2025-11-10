import React, { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import { Vector3 } from 'three'
import type { RootState } from '@/store'
import { NeuralNetwork } from './NeuralNetwork'
import type { ReasoningStep } from '@/types'

interface ReasoningDataConnectorProps {
  position?: Vector3
  scale?: number
  onReasoningUpdate?: (reasoning: ReasoningStep[]) => void
}

export const ReasoningDataConnector: React.FC<ReasoningDataConnectorProps> = ({
  position = new Vector3(0, 0, 0),
  scale = 1,
  onReasoningUpdate
}) => {
  const { responseData, messages } = useSelector((state: RootState) => state.app)
  const [isProcessing, setIsProcessing] = useState(false)
  const [currentReasoning, setCurrentReasoning] = useState<string>('')
  const [reasoningSteps, setReasoningSteps] = useState<ReasoningStep[]>([])
  
  // Enhanced reasoning parser that extracts decision trees
  const parseReasoningWithDecisionTrees = (reasoning: string): ReasoningStep[] => {
    if (!reasoning) return []
    
    // Split by common reasoning delimiters
    const segments = reasoning.split(/(?:\n\n|\. (?=[A-Z])|(?:First|Second|Third|Next|Then|Finally|However|Therefore|Because))/g)
      .filter(segment => segment.trim().length > 10)
    
    return segments.map((segment, index) => {
      const content = segment.trim()
      const step: ReasoningStep = {
        id: `reasoning-${Date.now()}-${index}`,
        content,
        confidence: calculateReasoningConfidence(content),
        timestamp: new Date(),
        type: determineReasoningType(content)
      }
      
      return step
    })
  }
  
  // Calculate confidence based on reasoning content analysis
  const calculateReasoningConfidence = (content: string): number => {
    const lowerContent = content.toLowerCase()
    
    // High confidence indicators
    const highConfidenceWords = ['will', 'must', 'definitely', 'clearly', 'obviously', 'certainly']
    const mediumConfidenceWords = ['should', 'likely', 'probably', 'appears', 'seems']
    const lowConfidenceWords = ['might', 'could', 'possibly', 'perhaps', 'maybe']
    
    let confidence = 0.5 // Base confidence
    
    // Adjust based on confidence indicators
    if (highConfidenceWords.some(word => lowerContent.includes(word))) {
      confidence += 0.3
    } else if (mediumConfidenceWords.some(word => lowerContent.includes(word))) {
      confidence += 0.1
    } else if (lowConfidenceWords.some(word => lowerContent.includes(word))) {
      confidence -= 0.2
    }
    
    // Adjust based on content length and structure
    if (content.length > 100) confidence += 0.1
    if (content.includes('because') || content.includes('therefore')) confidence += 0.1
    if (content.includes('?')) confidence -= 0.1
    
    return Math.max(0.1, Math.min(1.0, confidence))
  }
  
  // Determine reasoning type based on content
  const determineReasoningType = (content: string): 'analysis' | 'decision' | 'action' | 'reflection' => {
    const lowerContent = content.toLowerCase()
    
    // Decision indicators
    if (lowerContent.includes('decide') || lowerContent.includes('choose') || 
        lowerContent.includes('select') || lowerContent.includes('option') ||
        lowerContent.includes('alternative')) {
      return 'decision'
    }
    
    // Action indicators  
    if (lowerContent.includes('implement') || lowerContent.includes('execute') ||
        lowerContent.includes('perform') || lowerContent.includes('create') ||
        lowerContent.includes('build') || lowerContent.includes('run')) {
      return 'action'
    }
    
    // Analysis indicators
    if (lowerContent.includes('analyze') || lowerContent.includes('examine') ||
        lowerContent.includes('consider') || lowerContent.includes('evaluate') ||
        lowerContent.includes('assess') || lowerContent.includes('review')) {
      return 'analysis'
    }
    
    // Reflection indicators
    if (lowerContent.includes('result') || lowerContent.includes('outcome') ||
        lowerContent.includes('conclusion') || lowerContent.includes('summary') ||
        lowerContent.includes('learned') || lowerContent.includes('understand')) {
      return 'reflection'
    }
    
    // Default to analysis for general reasoning
    return 'analysis'
  }
  
  // Monitor for new reasoning data from /latest_answer endpoint
  useEffect(() => {
    if (responseData?.reasoning && responseData.reasoning !== currentReasoning) {
      setCurrentReasoning(responseData.reasoning)
      setIsProcessing(true)
      
      // Parse the new reasoning into steps
      const steps = parseReasoningWithDecisionTrees(responseData.reasoning)
      setReasoningSteps(steps)
      
      // Notify parent component
      if (onReasoningUpdate) {
        onReasoningUpdate(steps)
      }
      
      // Set processing state for visual feedback
      const processingTimer = setTimeout(() => {
        setIsProcessing(false)
      }, 3000) // Show processing for 3 seconds
      
      return () => clearTimeout(processingTimer)
    }
  }, [responseData?.reasoning, currentReasoning, onReasoningUpdate])
  
  // Monitor agent activity for processing state
  useEffect(() => {
    if (responseData?.agent_name && responseData?.status) {
      const isAgentActive = responseData.status === 'processing' || 
                           responseData.status === 'thinking' ||
                           responseData.status === 'analyzing'
      setIsProcessing(isAgentActive)
    }
  }, [responseData?.agent_name, responseData?.status])
  
  // Check for reasoning in recent messages
  useEffect(() => {
    const latestMessage = messages[messages.length - 1]
    if (latestMessage?.reasoning && latestMessage.reasoning !== currentReasoning) {
      setCurrentReasoning(latestMessage.reasoning)
      const steps = parseReasoningWithDecisionTrees(latestMessage.reasoning)
      setReasoningSteps(steps)
      
      if (onReasoningUpdate) {
        onReasoningUpdate(steps)
      }
    }
  }, [messages, currentReasoning, onReasoningUpdate])
  
  return (
    <NeuralNetwork
      position={position}
      scale={scale}
      isActive={isProcessing || reasoningSteps.length > 0}
    />
  )
}

// Hook for accessing reasoning data
export const useReasoningData = () => {
  const { responseData, messages } = useSelector((state: RootState) => state.app)
  
  const getCurrentReasoning = (): string => {
    // Priority: responseData.reasoning > latest message reasoning
    if (responseData?.reasoning) {
      return responseData.reasoning
    }
    
    const latestMessage = messages[messages.length - 1]
    if (latestMessage?.reasoning) {
      return latestMessage.reasoning
    }
    
    return ''
  }
  
  const getAgentStatus = () => ({
    name: responseData?.agent_name || '',
    status: responseData?.status || 'idle',
    isActive: Boolean(responseData?.agent_name && responseData?.status)
  })
  
  return {
    currentReasoning: getCurrentReasoning(),
    agentStatus: getAgentStatus(),
    hasReasoning: Boolean(getCurrentReasoning()),
    messages
  }
}