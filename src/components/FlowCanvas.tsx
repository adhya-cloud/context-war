"use client";
import { useEffect, useMemo } from "react";
import { ReactFlow, Background, Controls, MiniMap, Handle, Position, useNodesState, useEdgesState,
  type Node, type Edge, type NodeProps } from "@xyflow/react";

export interface VisualNode {id:string;label:string;detail:string;kind:string;state:string;selected?:boolean;x:number;y:number}
export interface VisualEdge {id:string;source:string;target:string;active?:boolean;label?:string}
type Data=VisualNode & Record<string,unknown>;
type FlowNode=Node<Data,"cwNode">;
function CardNode({data}:NodeProps<FlowNode>) {
  return <div className={"cw-flow-node kind-"+data.kind+" state-"+data.state+(data.selected?" chosen":"")}>
    <Handle type="target" position={Position.Left}/>
    <div className="cw-flow-kicker"><i/>{data.kind.replaceAll("_"," ")}</div>
    <strong>{data.label}</strong><small>{data.detail}</small>
    <Handle type="source" position={Position.Right}/>
  </div>;
}
const nodeTypes={cwNode:CardNode};
export default function FlowCanvas({nodes,edges,onSelect,mini=false}:{nodes:VisualNode[];edges:VisualEdge[];onSelect:(id:string)=>void;mini?:boolean}) {
  const incoming=useMemo<FlowNode[]>(()=>nodes.map(n=>({id:n.id,type:"cwNode",position:{x:n.x,y:n.y},data:{...n}})),[nodes]);
  const incomingEdges=useMemo<Edge[]>(()=>edges.map(e=>({id:e.id,source:e.source,target:e.target,label:e.label,
    animated:!!e.active,style:{stroke:e.active?"#a88bff":"#45536e",strokeWidth:e.active?2:1}})),[edges]);
  const [flowNodes,setNodes,onNodesChange]=useNodesState<FlowNode>(incoming);
  const [flowEdges,setEdges,onEdgesChange]=useEdgesState(incomingEdges);
  useEffect(()=>{setNodes(old=>incoming.map(n=>({...n,position:old.find(o=>o.id===n.id)?.position??n.position})));},[incoming,setNodes]);
  useEffect(()=>setEdges(incomingEdges),[incomingEdges,setEdges]);
  return <div className="cw-flow-canvas" aria-label="Interactive network graph">
    <ReactFlow nodes={flowNodes} edges={flowEdges} nodeTypes={nodeTypes} onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange} onNodeClick={(_,n)=>onSelect(n.id)} fitView fitViewOptions={{padding:.18}}
      minZoom={.15} maxZoom={2} nodesConnectable={false}>
      <Background color="#34435e" gap={22} size={1}/><Controls showInteractive={false}/>
      {mini&&<MiniMap pannable zoomable nodeColor="#7966c8" maskColor="#0b1125aa"/>}
    </ReactFlow>
  </div>;
}
