"use client"

import { useEffect, useState } from "react"

import { api, formatTime } from "@/lib/client"
import { PageHeader, Pager } from "./parts"

export function AuditLogPage() {
  return <LogPage title="审计日志" description="用白话记录谁在什么时候做了什么。密码和令牌不会出现。" path="/api/logs/audit" columns={["时间", "操作者", "做了什么"]} render={(row) => [formatTime(String(row.at)), String(row.actor_name || "—"), String(row.summary || "—")]} />
}

export function QueryLogPage() {
  return <LogPage title="查询记录" description="记录谁查过哪个地址，以及有没有收到邮件。" path="/api/logs/queries" columns={["时间", "身份", "地址", "结果"]} render={(row) => [formatTime(String(row.at)), String(row.actor_name), String(row.address), String(row.summary || "—")]} />
}

export function ServerLogPage() {
  const [rows, setRows] = useState<{ at: string; level: string; levelLabel: string; message: string }[]>([])
  useEffect(() => { void api<{ rows: { at: string; level: string; levelLabel: string; message: string }[] }>("/api/logs/server").then((result) => setRows(result.rows)) }, [])
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="服务端日志" description="当前进程里还没过期的运行记录。重启后清空。" />
      <div className="glass overflow-hidden rounded-3xl text-sm">
        {rows.map((row, index) => <div key={`${row.at}-${index}`} className="border-b px-4 py-3 last:border-0">{formatTime(row.at)} <span className="text-muted-foreground">{row.levelLabel || row.level}</span> {row.message}</div>)}
        {rows.length === 0 && <p className="px-4 py-10 text-sm text-muted-foreground">这段时间还没有日志。</p>}
      </div>
    </div>
  )
}

function LogPage({ title, description, path, columns, render }: { title: string; description: string; path: string; columns: string[]; render: (row: Record<string, unknown>) => string[] }) {
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState<Record<string, unknown>[]>([])
  const [total, setTotal] = useState(0)
  function load(next = page) { void api<{ rows: Record<string, unknown>[]; total: number }>(`${path}?page=${next}`).then((result) => { setRows(result.rows); setTotal(result.total) }) }
  useEffect(() => { load(1) }, [])
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={title} description={description} />
      <div className="glass overflow-hidden rounded-3xl">
        <table className="w-full text-sm">
          <thead className="border-b text-left text-muted-foreground"><tr>{columns.map((column) => <th key={column} className="px-4 py-3 font-medium">{column}</th>)}</tr></thead>
          <tbody>{rows.map((row, index) => <tr key={String(row.id ?? index)} className="border-b last:border-0">{render(row).map((cell, cellIndex) => <td key={`${index}-${cellIndex}`} className="px-4 py-3">{cell}</td>)}</tr>)}</tbody>
        </table>
        {rows.length === 0 && <p className="px-4 py-10 text-sm text-muted-foreground">还没有记录。</p>}
      </div>
      <Pager page={page} total={total} onPage={(next) => { setPage(next); load(next) }} />
    </div>
  )
}
