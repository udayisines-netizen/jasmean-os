import { createContext, useContext, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/auth-context'
import type { Organization, OrganizationMember, Role } from '@/types'

interface OrgContextValue {
  organization: Organization | null
  membership: OrganizationMember | null
  role: Role | null
  loading: boolean
}

const OrgContext = createContext<OrgContextValue | undefined>(undefined)

export function OrgProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()

  const { data, isLoading } = useQuery({
    queryKey: ['org-membership', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('organization_members')
        .select('*, organization:organizations(*)')
        .eq('user_id', user!.id)
        .eq('status', 'active')
        .maybeSingle()

      if (error) throw error
      if (!data) return null

      return {
        membership: data as OrganizationMember,
        organization: data.organization as Organization,
        role: (data as OrganizationMember).role,
      }
    },
    enabled: !!user,
  })

  return (
    <OrgContext.Provider
      value={{
        organization: data?.organization ?? null,
        membership: data?.membership ?? null,
        role: data?.role ?? null,
        loading: isLoading,
      }}
    >
      {children}
    </OrgContext.Provider>
  )
}

export function useOrganization() {
  const ctx = useContext(OrgContext)
  if (!ctx) throw new Error('useOrganization must be used within OrgProvider')
  return ctx
}
