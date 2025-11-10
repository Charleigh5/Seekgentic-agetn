import React, { useMemo, useEffect, useState, useRef } from 'react'
import { useSelector } from 'react-redux'
import { useFrame } from '@react-three/fiber'
import { Vector3, BufferGeometry, Float32BufferAttribute, Points, PointsMaterial, BufferAttribute } from 'three'
import * as THREE from 'three'
import type { RootState } from '@/store'
import { ThoughtParticle } from './ThoughtParticle'
import { NeuralPathway, PathwayFlow } from './NeuralPathway'
import { PulsingReasoningNode } from './PulsingReasoningNode'
import { useReasoningData } from './ReasoningDataConnector'
import type { ReasoningStep, ThoughtProcess } from '@/types'

interface NeuralNetworkProps {
  position?: Vector3
  scale?: number
  isActive?: boolean
}

export const NeuralNetwork: React.FC<NeuralNetworkProps> = ({
  position = new Vector3(0, 2, 0),
  scale = 1,
  isActive = true
}) => {
  const { responseData } = useSelector((state: RootState) => state.app)
  const { currentReasoning, agentStatus, hasReasoning } = useReasoningData()
  const [thoughtNodes, setThoughtNodes] = useState<ReasoningStep[]>([])
  const [pathways, setPathways] = useState<Array<{
    from: Vector3
    to: Vector3
    strength: number
    type: 'reasoning' | 'data' | 'feedback'
  }>>([])
  
  // Refs for particle system
  const particleSystemRef = useRef<Points>(null)
  const particleGeometryRef = useRef<BufferGeometry>(null)
  const particleMaterialRef = useRef<PointsMaterial>(null)
  const [particleCount] = useState(800) // Increased for better visualization
  
  // Parse reasoning text into thought nodes with enhanced analysis
  const parseReasoning = (reasoning: string): ReasoningStep[] => {
    if (!reasoning) return []
    
    // Enhanced parsing to extract decision points and key concepts
    const sentences = reasoning.split(/[.!?]+/).filter(s => s.trim().length > 0)
    const keyPhrases = extractKeyPhrases(reasoning)
    
    return sentences.map((sentence, index) => {
      const content = sentence.trim()
      const confidence = calculateConfidence(content, keyPhrases)
      
      return {
        id: `thought-${index}`,
        content,
        confidence,
        timestamp: new Date(),
        type: determineThoughtType(content)
      }
    })
  }
  
  // Extract key phrases that indicate important reasoning points
  const extractKeyPhrases = (text: string): string[] => {
    const keyWords = [
      'analyze', 'consider', 'evaluate', 'determine', 'decide', 'conclude',
      'implement', 'execute', 'perform', 'create', 'build', 'develop',
      'because', 'therefore', 'however', 'although', 'since', 'given',
      'important', 'critical', 'essential', 'necessary', 'optimal', 'best'
    ]
    
    return keyWords.filter(word => 
      text.toLowerCase().includes(word)
    )
  }
  
  // Calculate confidence based on content analysis
  const calculateConfidence = (content: string, keyPhrases: string[]): number => {
    const baseConfidence = 0.5
    const lengthFactor = Math.min(content.length / 100, 0.3) // Longer sentences get slight boost
    const keyPhraseFactor = keyPhrases.length * 0.05 // Key phrases increase confidence
    const certaintyWords = ['will', 'must', 'should', 'definitely', 'clearly'].some(word => 
      content.toLowerCase().includes(word)
    ) ? 0.2 : 0
    
    return Math.min(baseConfidence + lengthFactor + keyPhraseFactor + certaintyWords, 1.0)
  }
  
  // Determine thought type based on content
  const determineThoughtType = (content: string): 'analysis' | 'decision' | 'action' | 'reflection' => {
    const lowerContent = content.toLowerCase()
    
    if (lowerContent.includes('analy') || lowerContent.includes('examin') || lowerContent.includes('consider')) {
      return 'analysis'
    } else if (lowerContent.includes('decid') || lowerContent.includes('choos') || lowerContent.includes('select')) {
      return 'decision'
    } else if (lowerContent.includes('execut') || lowerContent.includes('implement') || lowerContent.includes('perform')) {
      return 'action'
    } else {
      return 'reflection'
    }
  }
  
  // Generate 3D positions for thought nodes
  const nodePositions = useMemo(() => {
    if (thoughtNodes.length === 0) return []
    
    return thoughtNodes.map((_, index) => {
      const angle = (index / thoughtNodes.length) * Math.PI * 2
      const radius = 2 * scale
      const height = (Math.sin(index * 0.5) * 0.5) * scale
      
      return new Vector3(
        position.x + Math.cos(angle) * radius,
        position.y + height,
        position.z + Math.sin(angle) * radius
      )
    })
  }, [thoughtNodes, position, scale])
  
  // Generate pathways between related thoughts
  const generatePathways = () => {
    const newPathways: typeof pathways = []
    
    for (let i = 0; i < thoughtNodes.length - 1; i++) {
      const currentNode = thoughtNodes[i]
      const nextNode = thoughtNodes[i + 1]
      const currentPos = nodePositions[i]
      const nextPos = nodePositions[i + 1]
      
      if (currentPos && nextPos) {
        // Determine pathway strength based on thought relationship
        const strength = calculateThoughtRelation(currentNode, nextNode)
        
        if (strength > 0.3) {
          newPathways.push({
            from: currentPos,
            to: nextPos,
            strength,
            type: getPathwayType(currentNode.type, nextNode.type)
          })
        }
      }
    }
    
    // Add some cross-connections for complex reasoning
    for (let i = 0; i < thoughtNodes.length; i++) {
      for (let j = i + 2; j < Math.min(i + 4, thoughtNodes.length); j++) {
        const nodeA = thoughtNodes[i]
        const nodeB = thoughtNodes[j]
        const posA = nodePositions[i]
        const posB = nodePositions[j]
        
        if (posA && posB) {
          const strength = calculateThoughtRelation(nodeA, nodeB) * 0.6 // Weaker cross-connections
          
          if (strength > 0.4) {
            newPathways.push({
              from: posA,
              to: posB,
              strength,
              type: 'reasoning'
            })
          }
        }
      }
    }
    
    setPathways(newPathways)
  }
  
  // Calculate relationship strength between thoughts
  const calculateThoughtRelation = (nodeA: ReasoningStep, nodeB: ReasoningStep): number => {
    // Base strength on type compatibility
    const typeCompatibility = getTypeCompatibility(nodeA.type, nodeB.type)
    
    // Add confidence factor
    const confidenceFactor = (nodeA.confidence + nodeB.confidence) / 2
    
    // Add content similarity (simplified)
    const contentSimilarity = calculateContentSimilarity(nodeA.content, nodeB.content)
    
    return (typeCompatibility * 0.5 + confidenceFactor * 0.3 + contentSimilarity * 0.2)
  }
  
  // Get type compatibility score
  const getTypeCompatibility = (typeA: string, typeB: string): number => {
    const compatibilityMatrix: Record<string, Record<string, number>> = {
      analysis: { analysis: 0.8, decision: 0.9, action: 0.6, reflection: 0.7 },
      decision: { analysis: 0.9, decision: 0.7, action: 0.95, reflection: 0.5 },
      action: { analysis: 0.6, decision: 0.95, action: 0.8, reflection: 0.8 },
      reflection: { analysis: 0.7, decision: 0.5, action: 0.8, reflection: 0.9 }
    }
    
    return compatibilityMatrix[typeA]?.[typeB] || 0.5
  }
  
  // Simple content similarity calculation
  const calculateContentSimilarity = (contentA: string, contentB: string): number => {
    const wordsA = contentA.toLowerCase().split(/\s+/)
    const wordsB = contentB.toLowerCase().split(/\s+/)
    
    const commonWords = wordsA.filter(word => wordsB.includes(word))
    const totalWords = new Set([...wordsA, ...wordsB]).size
    
    return commonWords.length / totalWords
  }
  
  // Get pathway type based on thought types
  const getPathwayType = (fromType: string, toType: string): 'reasoning' | 'data' | 'feedback' => {
    if (fromType === 'analysis' && toType === 'decision') return 'reasoning'
    if (fromType === 'decision' && toType === 'action') return 'data'
    if (fromType === 'action' && toType === 'reflection') return 'feedback'
    return 'reasoning'
  }
  
  // Update thought nodes when reasoning changes - now using enhanced reasoning data
  useEffect(() => {
    if (currentReasoning) {
      const nodes = parseReasoning(currentReasoning)
      setThoughtNodes(nodes)
    } else if (responseData?.reasoning) {
      // Fallback to direct responseData if reasoning hook doesn't have data
      const nodes = parseReasoning(responseData.reasoning)
      setThoughtNodes(nodes)
    }
  }, [currentReasoning, responseData?.reasoning])
  
  // Generate pathways when nodes change
  useEffect(() => {
    if (thoughtNodes.length > 0 && nodePositions.length > 0) {
      generatePathways()
    }
  }, [thoughtNodes, nodePositions])
  
  // Initialize particle system for thought flow
  const particlePositions = useMemo(() => {
    const positions = new Float32Array(particleCount * 3)
    const colors = new Float32Array(particleCount * 3)
    const sizes = new Float32Array(particleCount)
    
    for (let i = 0; i < particleCount; i++) {
      // Distribute particles in a neural network pattern
      const angle = (i / particleCount) * Math.PI * 4
      const radius = (Math.random() * 3 + 1) * scale
      const height = (Math.random() - 0.5) * 2 * scale
      
      positions[i * 3] = Math.cos(angle) * radius
      positions[i * 3 + 1] = height
      positions[i * 3 + 2] = Math.sin(angle) * radius
      
      // Color based on position and activity
      const activity = isActive ? 1.0 : 0.3
      colors[i * 3] = 0.29 * activity     // R
      colors[i * 3 + 1] = 0.56 * activity // G  
      colors[i * 3 + 2] = 0.89 * activity // B
      
      // Size based on importance
      sizes[i] = Math.random() * 0.02 + 0.01
    }
    
    return { positions, colors, sizes }
  }, [particleCount, scale, isActive])
  
  // Animate particle system
  useFrame((state) => {
    if (!particleSystemRef.current || !particleGeometryRef.current) return
    
    const time = state.clock.getElapsedTime()
    const positions = particleGeometryRef.current.attributes.position.array as Float32Array
    const colors = particleGeometryRef.current.attributes.color.array as Float32Array
    
    for (let i = 0; i < particleCount; i++) {
      const i3 = i * 3
      
      if (isActive && thoughtNodes.length > 0) {
        // Create flowing patterns between thought nodes
        const nodeIndex = Math.floor((i / particleCount) * thoughtNodes.length)
        const targetPos = nodePositions[nodeIndex]
        
        if (targetPos) {
          // Move particles toward thought nodes
          const currentPos = new Vector3(positions[i3], positions[i3 + 1], positions[i3 + 2])
          const direction = targetPos.clone().sub(currentPos).normalize()
          const speed = 0.005 * (thoughtNodes[nodeIndex]?.confidence || 0.5)
          
          positions[i3] += direction.x * speed
          positions[i3 + 1] += direction.y * speed
          positions[i3 + 2] += direction.z * speed
          
          // Add organic movement
          positions[i3] += Math.sin(time * 2 + i * 0.1) * 0.002
          positions[i3 + 1] += Math.cos(time * 1.5 + i * 0.1) * 0.002
          
          // Enhance colors based on thought activity
          const confidence = thoughtNodes[nodeIndex]?.confidence || 0.5
          const pulse = Math.sin(time * 4 + i * 0.2) * 0.3 + 0.7
          
          colors[i3] = 0.29 * confidence * pulse
          colors[i3 + 1] = 0.56 * confidence * pulse
          colors[i3 + 2] = 0.89 * confidence * pulse
        }
      } else {
        // Idle floating animation
        positions[i3] += Math.sin(time + i * 0.1) * 0.001
        positions[i3 + 1] += Math.cos(time * 0.8 + i * 0.1) * 0.001
        
        // Dim colors for idle state
        colors[i3] = 0.29 * 0.3
        colors[i3 + 1] = 0.56 * 0.3
        colors[i3 + 2] = 0.89 * 0.3
      }
    }
    
    particleGeometryRef.current.attributes.position.needsUpdate = true
    particleGeometryRef.current.attributes.color.needsUpdate = true
  })
  
  // Generate decision tree branches
  const decisionBranches = useMemo(() => {
    if (thoughtNodes.length < 2) return []
    
    const branches: Array<{
      start: Vector3
      end: Vector3
      confidence: number
      type: string
    }> = []
    
    thoughtNodes.forEach((node, index) => {
      if (node.type === 'decision' && index < nodePositions.length) {
        const startPos = nodePositions[index]
        
        // Create branches for different decision outcomes
        const branchCount = Math.min(3, Math.floor(node.confidence * 4) + 1)
        
        for (let b = 0; b < branchCount; b++) {
          const angle = (b / branchCount) * Math.PI * 0.5 - Math.PI * 0.25
          const distance = 1.5 * scale * node.confidence
          
          const endPos = new Vector3(
            startPos.x + Math.cos(angle) * distance,
            startPos.y + (b - branchCount / 2) * 0.3,
            startPos.z + Math.sin(angle) * distance
          )
          
          branches.push({
            start: startPos,
            end: endPos,
            confidence: node.confidence * (1 - b * 0.2), // Diminishing confidence for alternatives
            type: node.type
          })
        }
      }
    })
    
    return branches
  }, [thoughtNodes, nodePositions, scale])
  
  if (!isActive || thoughtNodes.length === 0) {
    return (
      <group position={position}>
        {/* Idle neural network visualization with particle system */}
        <points ref={particleSystemRef}>
          <bufferGeometry ref={particleGeometryRef}>
            <bufferAttribute
              attach="attributes-position"
              count={particleCount}
              array={particlePositions.positions}
              itemSize={3}
            />
            <bufferAttribute
              attach="attributes-color"
              count={particleCount}
              array={particlePositions.colors}
              itemSize={3}
            />
            <bufferAttribute
              attach="attributes-size"
              count={particleCount}
              array={particlePositions.sizes}
              itemSize={1}
            />
          </bufferGeometry>
          <pointsMaterial
            size={0.02}
            vertexColors
            transparent
            opacity={0.6}
            sizeAttenuation
          />
        </points>
        
        {/* Central idle core */}
        <mesh>
          <sphereGeometry args={[0.1, 16, 16]} />
          <meshStandardMaterial
            color="#4A90E2"
            emissive="#4A90E2"
            emissiveIntensity={0.2}
            transparent
            opacity={0.5}
          />
        </mesh>
      </group>
    )
  }
  
  return (
    <group position={position} scale={scale}>
      {/* Enhanced particle system for thought flow */}
      <points ref={particleSystemRef}>
        <bufferGeometry ref={particleGeometryRef}>
          <bufferAttribute
            attach="attributes-position"
            count={particleCount}
            array={particlePositions.positions}
            itemSize={3}
          />
          <bufferAttribute
            attach="attributes-color"
            count={particleCount}
            array={particlePositions.colors}
            itemSize={3}
          />
          <bufferAttribute
            attach="attributes-size"
            count={particleCount}
            array={particlePositions.sizes}
            itemSize={1}
          />
        </bufferGeometry>
        <pointsMaterial
          ref={particleMaterialRef}
          size={0.03}
          vertexColors
          transparent
          opacity={isActive ? 0.8 : 0.4}
          sizeAttenuation
          blending={THREE.AdditiveBlending}
        />
      </points>
      
      {/* Render enhanced pulsing reasoning nodes */}
      {thoughtNodes.map((node, index) => {
        const nodePosition = nodePositions[index]
        if (!nodePosition) return null
        
        return (
          <group key={node.id}>
            {/* Enhanced pulsing reasoning node */}
            <PulsingReasoningNode
              reasoningStep={node}
              position={nodePosition}
              isActive={isActive && (agentStatus.isActive || hasReasoning)}
              scale={scale}
            />
            
            {/* Individual thought particle for flow visualization */}
            <ThoughtParticle
              position={nodePosition}
              target={nodePositions[(index + 1) % nodePositions.length] || nodePosition}
              intensity={node.confidence}
              confidence={node.confidence}
              type={node.type}
              isActive={isActive && (agentStatus.isActive || hasReasoning)}
            />
          </group>
        )
      })}
      
      {/* Render neural pathways */}
      {pathways.map((pathway, index) => (
        <NeuralPathway
          key={`pathway-${index}`}
          startPoint={pathway.from}
          endPoint={pathway.to}
          strength={pathway.strength}
          isActive={isActive}
          type={pathway.type}
        />
      ))}
      
      {/* Render decision tree branches */}
      {decisionBranches.map((branch, index) => (
        <DecisionBranch
          key={`branch-${index}`}
          startPoint={branch.start}
          endPoint={branch.end}
          confidence={branch.confidence}
          isActive={isActive}
        />
      ))}
      
      {/* Central processing core with enhanced visualization */}
      <mesh position={[0, 0, 0]}>
        <sphereGeometry args={[0.15, 32, 32]} />
        <meshStandardMaterial
          color="#BD10E0"
          emissive="#BD10E0"
          emissiveIntensity={isActive ? 0.4 : 0.1}
          metalness={0.8}
          roughness={0.2}
        />
      </mesh>
      
      {/* Ambient particle field around core */}
      <AmbientParticleField
        center={new Vector3(0, 0, 0)}
        radius={3}
        particleCount={100}
        isActive={isActive}
      />
    </group>
  )
}



// Decision branch visualization
interface DecisionBranchProps {
  startPoint: Vector3
  endPoint: Vector3
  confidence: number
  isActive: boolean
}

const DecisionBranch: React.FC<DecisionBranchProps> = ({ 
  startPoint, 
  endPoint, 
  confidence, 
  isActive 
}) => {
  const lineRef = useRef<THREE.Line>(null)
  
  const geometry = useMemo(() => {
    const points = [startPoint, endPoint]
    return new BufferGeometry().setFromPoints(points)
  }, [startPoint, endPoint])
  
  useFrame((state) => {
    if (!lineRef.current) return
    
    const time = state.clock.getElapsedTime()
    const material = lineRef.current.material as THREE.LineBasicMaterial
    
    if (isActive) {
      const pulse = Math.sin(time * 4) * 0.3 + 0.7
      material.opacity = pulse * confidence
    } else {
      material.opacity = confidence * 0.3
    }
  })
  
  return (
    <line ref={lineRef} geometry={geometry}>
      <lineBasicMaterial
        color="#F5A623"
        transparent
        opacity={confidence}
        linewidth={2}
      />
    </line>
  )
}

// Ambient particle field component
interface AmbientParticleFieldProps {
  center: Vector3
  radius: number
  particleCount: number
  isActive: boolean
}

const AmbientParticleField: React.FC<AmbientParticleFieldProps> = ({
  center,
  radius,
  particleCount,
  isActive
}) => {
  const pointsRef = useRef<Points>(null)
  
  const geometry = useMemo(() => {
    const geometry = new BufferGeometry()
    const positions = new Float32Array(particleCount * 3)
    
    for (let i = 0; i < particleCount; i++) {
      const angle = Math.random() * Math.PI * 2
      const distance = Math.random() * radius
      const height = (Math.random() - 0.5) * radius
      
      positions[i * 3] = center.x + Math.cos(angle) * distance
      positions[i * 3 + 1] = center.y + height
      positions[i * 3 + 2] = center.z + Math.sin(angle) * distance
    }
    
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
    return geometry
  }, [center, radius, particleCount])
  
  useFrame((state) => {
    if (!pointsRef.current) return
    
    const time = state.clock.getElapsedTime()
    const positions = pointsRef.current.geometry.attributes.position.array as Float32Array
    
    for (let i = 0; i < particleCount; i++) {
      const i3 = i * 3
      
      // Gentle orbital motion
      positions[i3] += Math.sin(time * 0.5 + i * 0.1) * 0.001
      positions[i3 + 1] += Math.cos(time * 0.3 + i * 0.1) * 0.001
      positions[i3 + 2] += Math.sin(time * 0.7 + i * 0.1) * 0.001
    }
    
    pointsRef.current.geometry.attributes.position.needsUpdate = true
  })
  
  return (
    <points ref={pointsRef} geometry={geometry}>
      <pointsMaterial
        size={0.01}
        color="#BD10E0"
        transparent
        opacity={isActive ? 0.4 : 0.2}
        sizeAttenuation
      />
    </points>
  )
}