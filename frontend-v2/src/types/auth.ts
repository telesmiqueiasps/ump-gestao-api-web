export type OrgType = 'federation' | 'local_ump'

export interface AuthUser {
  id: string
  full_name: string
  organization_id: string
  organization_type: OrgType
  roles: string[]
  custom_permissions?: Record<string, boolean> | null
}

export interface OrgProfile {
  id: string
  name: string
  presbytery_name?: string | null
  synodal_name?: string | null
  church_name?: string | null
  pastor_name?: string | null
  pastor_contact?: string | null
  organization_date?: string | null
  address?: string | null
  cep?: string | null
  logradouro?: string | null
  numero?: string | null
  bairro?: string | null
  cidade?: string | null
  estado?: string | null
  latitude?: number | null
  longitude?: number | null
  logo_url?: string | null
  theme_color?: string | null
  society_type?: string | null
  is_active: boolean
}

export interface LoginOrgOption {
  user_id: string
  organization_id: string
  org_name?: string
  organization_name?: string
  organization_type: OrgType
  role?: string
  roles?: string[]
}

export interface LoginResponse {
  requires_org_selection?: boolean
  organizations?: LoginOrgOption[]
  access_token?: string
  refresh_token?: string
  user_id?: string
  full_name?: string
  organization_id?: string
  organization_type?: OrgType
  roles?: string[]
  custom_permissions?: Record<string, boolean> | null
}
