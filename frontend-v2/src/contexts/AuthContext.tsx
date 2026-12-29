import React, { createContext, useContext, useState, useCallback, useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/api'
import type { AuthUser, LoginResponse, OrgProfile } from '../types/auth'

interface PermissionsResponse {
  role_permissions?: Record<string, string[]>
  custom_permissions?: Record<string, boolean>
}

interface AuthContextValue {
  user: AuthUser | null
  org: OrgProfile | null
  rolePermissions: Record<string, string[]> | null
  isAuthenticated: boolean
  isFederation: boolean
  isLocalUmp: boolean
  isAdmin: boolean
  isLoadingOrg: boolean
  hasRole: (...roles: string[]) => boolean
  canAccessPage: (page: string) => boolean
  completeLogin: (data: LoginResponse) => void
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

function readStoredUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem('user')
    return raw ? (JSON.parse(raw) as AuthUser) : null
  } catch {
    return null
  }
}

const DEFAULT_PAGE_ROLES: Record<string, string[] | null> = {
  dashboard: null,
  profile: null,
  finances: ['presidente', 'vice_presidente', 'tesoureiro', 'conselheiro', 'secretario_presbiterial'],
  members: ['presidente', 'vice_presidente', 'tesoureiro', 'conselheiro', 'secretario_presbiterial'],
  board: ['presidente', 'vice_presidente', 'conselheiro', 'secretario_presbiterial'],
  users: ['presidente', 'vice_presidente', 'secretario_presbiterial'],
  'local-umps': ['presidente', 'vice_presidente', 'conselheiro', 'secretario_presbiterial'],
  secretary: ['presidente', 'vice_presidente', '1_secretario', '2_secretario', 'secretario_executivo', 'conselheiro', 'secretario_presbiterial'],
  president: ['presidente', 'vice_presidente', 'conselheiro', 'secretario_presbiterial'],
  'ump-statistics': ['presidente', 'vice_presidente', 'tesoureiro', '1_secretario', '2_secretario', 'secretario_executivo', 'secretario_presbiterial', 'conselheiro'],
  notices: null,
  calendar: null,
  signature: null,
  eleicoes: ['presidente', 'vice_presidente', 'tesoureiro', '1_secretario', '2_secretario', 'secretario_executivo', 'secretario_presbiterial', 'conselheiro'],
  congressos: ['presidente', 'vice_presidente', 'tesoureiro', '1_secretario', '2_secretario', 'secretario_executivo', 'secretario_presbiterial', 'conselheiro'],
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient()
  const [user, setUser] = useState<AuthUser | null>(() =>
    localStorage.getItem('access_token') ? readStoredUser() : null
  )

  const isAuthenticated = !!user && !!localStorage.getItem('access_token')
  const isFederation = user?.organization_type === 'federation'
  const isLocalUmp = user?.organization_type === 'local_ump'
  const isAdmin = user?.organization_id === 'cf5aaa60-0fd1-4ee5-a0cd-a37849b87a09'

  const { data: org = null, isLoading: isLoadingOrg } = useQuery<OrgProfile>({
    queryKey: ['org-profile', user?.organization_id, user?.organization_type],
    queryFn: () =>
      api.get<OrgProfile>(
        user?.organization_type === 'federation' ? '/api/federations/me' : '/api/local-umps/me'
      ),
    enabled: isAuthenticated,
    staleTime: 5 * 60 * 1000,
  })

  const { data: permData } = useQuery<PermissionsResponse>({
    queryKey: ['user-permissions', user?.id, user?.organization_id],
    queryFn: () => api.get<PermissionsResponse>('/api/users/me/permissions'),
    enabled: isAuthenticated,
    staleTime: 5 * 60 * 1000,
  })

  const completeLogin = useCallback(
    (data: LoginResponse) => {
      if (!data.access_token || !data.user_id || !data.organization_id || !data.organization_type) {
        throw new Error('Resposta de autenticação incompleta.')
      }
      localStorage.setItem('access_token', data.access_token)
      if (data.refresh_token) localStorage.setItem('refresh_token', data.refresh_token)

      const nextUser: AuthUser = {
        id: data.user_id,
        full_name: data.full_name || 'Usuário',
        organization_id: data.organization_id,
        organization_type: data.organization_type,
        roles: data.roles || [],
        custom_permissions: data.custom_permissions || null,
      }
      localStorage.setItem('user', JSON.stringify(nextUser))
      setUser(nextUser)
      queryClient.invalidateQueries()
    },
    [queryClient]
  )

  const logout = useCallback(() => {
    localStorage.removeItem('access_token')
    localStorage.removeItem('refresh_token')
    localStorage.removeItem('user')
    setUser(null)
    queryClient.clear()
  }, [queryClient])

  const hasRole = useCallback(
    (...roles: string[]) => {
      if (!user?.roles) return false
      return roles.some((r) => user.roles.includes(r))
    },
    [user]
  )

  const rolePermissions = permData?.role_permissions ?? null
  const effectiveCustomPerms = permData?.custom_permissions ?? user?.custom_permissions ?? null

  const canAccessPage = useCallback(
    (page: string) => {
      if (!user) return false
      if (page === 'local-umps' && !isFederation) return false

      if (effectiveCustomPerms && typeof effectiveCustomPerms[page] === 'boolean') {
        return effectiveCustomPerms[page]
      }

      if (page === 'users' || page === 'site') {
        if (!isFederation) return false
        return user.roles.some((r) =>
          ['presidente', 'vice_presidente', 'secretario_presbiterial'].includes(r),
        )
      }

      if (rolePermissions && user.roles.length > 0) {
        let foundRole = false
        for (const r of user.roles) {
          if (Array.isArray(rolePermissions[r])) {
            foundRole = true
            if (rolePermissions[r].includes(page)) return true
          }
        }
        if (foundRole) return false
      }

      const allowed = DEFAULT_PAGE_ROLES[page]
      if (allowed === null) return true
      if (!allowed) return false
      return user.roles.some((r) => allowed.includes(r))
    },
    [user, isFederation, effectiveCustomPerms, rolePermissions]
  )

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      org,
      rolePermissions,
      isAuthenticated,
      isFederation,
      isLocalUmp,
      isAdmin,
      isLoadingOrg,
      hasRole,
      canAccessPage,
      completeLogin,
      logout,
    }),
    [user, org, rolePermissions, isAuthenticated, isFederation, isLocalUmp, isAdmin, isLoadingOrg, hasRole, canAccessPage, completeLogin, logout]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider')
  return ctx
}
