import React, { useRef, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { Vector3, Color } from 'three'
import * as THREE from 'three'
import type { ReasoningStep } from '@/types'

interface PulsingReasoningNodeProps {
  reasoningStep: ReasoningStep
  position: Vector3
  isActive: boolean
  scale?: number
}

const REASONING_COLORS = {
  analysis: '#4A90E2',    // Blue - analytical thinking
  decision: '#F5A623',    // Orange - decision points  
  action: '#50E3C2',      // Cyan - action items
  reflection: '#BD10E0'   // Purple - reflection/learning
}

const REASONING_GEOMETRIES = {
  analysis: 'sphere',
  decision: 'octahedron', 
  action: 'box',
  reflection: 'tetrahedron'
}

export const PulsingReasoningNode: React.FC<PulsingReasoningNodeProps> = ({
  reasoningStep,
  position,
  isActive,
  scale = 1
}) => {
  const meshRef = useRef<THREE.Mesh>(null)
  const materialRef = useRef<THREE.MeshStandardMaterial>(null)
  const glowRef = useRef<THREE.Mesh>(null)
  
  const color = useMemo(() => new Color(REASONING_COLORS[reasoningStep.type]), [reasoningStep.type])
  
  // Dynamic size based on confidence and content importance
  const nodeSize = useMemo(() => {
    const baseSize = 0.1 * scale
    const confidenceMultiplier = 0.5 + (reasoningStep.confidence * 1.5)
    const contentMultiplier = Math.min(reasoningStep.content.length / 100, 2)
    
    return baseSize * confidenceMultiplier * contentMultiplier
  }, [reasoningStep.confidence, reasoningStep.content.length, scale])
  
  // Pulsing animation based on reasoning importance
  useFrame((state) => {
    if (!meshRef.current || !materialRef.current || !glowRef.current) return
    
    const time = state.clock.getElapsedTime()
    const stepTime = (time - reasoningStep.timestamp.getTime() / 1000) % 10
    
    if (isActive) {
      // Main pulsing effect - faster for decisions, slower for analysis
      const pulseSpeed = reasoningStep.type === 'decision' ? 4 : 
                        reasoningStep.type === 'action' ? 3 : 2
      const pulse = Math.sin(time * pulseSpeed + reasoningStep.confidence * 5) * 0.4 + 0.6
      
      // Scale based on pulse and confidence
      const dynamicScale = pulse * reasoningStep.confidence * (0.8 + stepTime * 0.02)
      meshRef.current.scale.setScalar(dynamicScale)
      
      // Emissive intensity based on confidence and pulse
      materialRef.current.emissiveIntensity = reasoningStep.confidence * pulse * 0.6
      
      // Glow effect for high-confidence reasoning
      if (reasoningStep.confidence > 0.7) {
        glowRef.current.scale.setScalar(dynamicScale * 1.5)
        const glowMaterial = glowRef.current.material as THREE.MeshBasicMaterial
        glowMaterial.opacity = (reasoningStep.confidence - 0.7) * pulse * 0.3
      }
      
      // Rotation for decision nodes to show branching
      if (reasoningStep.type === 'decision') {
        meshRef.current.rotation.y = time * 0.5
        meshRef.current.rotation.x = Math.sin(time * 0.3) * 0.2
      }
      
      // Gentle floating for analysis nodes
      if (reasoningStep.type === 'analysis') {
        meshRef.current.position.y = position.y + Math.sin(time * 0.8) * 0.05
      }
      
    } else {
      // Idle state - gentle breathing effect
      const idle = Math.sin(time * 0.5) * 0.1 + 0.9
      meshRef.current.scale.setScalar(idle * 0.6)
      materialRef.current.emissiveIntensity = 0.1
      
      if (glowRef.current) {
        const glowMaterial = glowRef.current.material as THREE.MeshBasicMaterial
        glowMaterial.opacity = 0.05
      }
    }
  })
  
  // Create geometry based on reasoning type
  const createGeometry = () => {
    const geometryType = REASONING_GEOMETRIES[reasoningStep.type]
    
    switch (geometryType) {
      case 'octahedron':
        return <octahedronGeometry args={[nodeSize, 0]} />
      case 'box':
        return <boxGeometry args={[nodeSize * 1.2, nodeSize * 1.2, nodeSize * 1.2]} />
      case 'tetrahedron':
        return <tetrahedronGeometry args={[nodeSize * 1.1, 0]} />
      default:
        return <sphereGeometry args={[nodeSize, 16, 16]} />
    }
  }
  
  return (
    <group position={position}>
      {/* Main reasoning node */}
      <mesh ref={meshRef}>
        {createGeometry()}
        <meshStandardMaterial
          ref={materialRef}
          color={color}
          emissive={color}
          emissiveIntensity={0.2}
          metalness={0.3}
          roughness={0.4}
          transparent
          opacity={0.9}
        />
      </mesh>
      
      {/* Glow effect for high-confidence reasoning */}
      {reasoningStep.confidence > 0.7 && (
        <mesh ref={glowRef}>
          <sphereGeometry args={[nodeSize * 1.5, 16, 16]} />
          <meshBasicMaterial
            color={color}
            transparent
            opacity={0.2}
            side={THREE.BackSide}
          />
        </mesh>
      )}
      
      {/* Confidence indicator ring */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[nodeSize * 1.2, nodeSize * 1.4, 16]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={reasoningStep.confidence * 0.5}
          side={THREE.DoubleSide}
        />
      </mesh>
      
      {/* Decision branches for decision-type reasoning */}
      {reasoningStep.type === 'decision' && isActive && (
        <DecisionBranches
          center={position}
          confidence={reasoningStep.confidence}
          color={color}
          scale={scale}
        />
      )}
    </group>
  )
}

// Component for visualizing decision branches
interface DecisionBranchesProps {
  center: Vector3
  confidence: number
  color: Color
  scale: number
}

const DecisionBranches: React.FC<DecisionBranchesProps> = ({
  center,
  confidence,
  color,
  scale
}) => {
  const branchCount = Math.floor(confidence * 3) + 2 // 2-5 branches based on confidence
  
  return (
    <group>
      {Array.from({ length: branchCount }, (_, index) => {
        const angle = (index / branchCount) * Math.PI * 2
        const distance = 0.5 * scale * confidence
        
        const branchEnd = new Vector3(
          center.x + Math.cos(angle) * distance,
          center.y + (Math.sin(angle * 2) * 0.1),
          center.z + Math.sin(angle) * distance
        )
        
        return (
          <BranchLine
            key={index}
            start={center}
            end={branchEnd}
            confidence={confidence * (1 - index * 0.1)} // Diminishing confidence
            color={color}
          />
        )
      })}
    </group>
  )
}

// Individual branch line component
interface BranchLineProps {
  start: Vector3
  end: Vector3
  confidence: number
  color: Color
}

const BranchLine: React.FC<BranchLineProps> = ({ start, end, confidence, color }) => {
  const lineRef = useRef<THREE.Line>(null)
  
  const geometry = useMemo(() => {
    const points = [start, end]
    return new THREE.BufferGeometry().setFromPoints(points)
  }, [start, end])
  
  useFrame((state) => {
    if (!lineRef.current) return
    
    const time = state.clock.getElapsedTime()
    const material = lineRef.current.material as THREE.LineBasicMaterial
    
    // Pulsing opacity based on confidence
    const pulse = Math.sin(time * 3) * 0.3 + 0.7
    material.opacity = confidence * pulse * 0.6
  })
  
  return (
    <line ref={lineRef} geometry={geometry}>
      <lineBasicMaterial
        color={color}
        transparent
        opacity={confidence * 0.6}
        linewidth={2}
      />
    </line>
  )
}