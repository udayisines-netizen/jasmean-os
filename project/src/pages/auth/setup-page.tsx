import { useEffect, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Loader2, CheckCircle2 } from 'lucide-react'
import { useAuth } from '@/contexts/auth-context'
import { organizationsService } from '@/services/organizations.service'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'

const setupSchema = z.object({
  fullName: z.string().min(2, 'Enter your full name'),
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  orgName: z.string().min(2, 'Organization name is required'),
})

type SetupValues = z.infer<typeof setupSchema>

export function SetupPage() {
  const { signUp } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const [step, setStep] = useState<'form' | 'done'>('form')

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<SetupValues>({
    resolver: zodResolver(setupSchema),
    defaultValues: { orgName: 'Jasmean' },
  })

  useEffect(() => {
    organizationsService.isSetupComplete().then((complete) => {
      if (complete) navigate('/login', { replace: true })
    })
  }, [navigate])

  const onSubmit = async (values: SetupValues) => {
    setError(null)
    try {
      const { error: signUpError } = await signUp(values.email, values.password)
      if (signUpError) {
        setError(signUpError)
        return
      }

      const slug = values.orgName.toLowerCase().replace(/[^a-z0-9]+/g, '-')
      await organizationsService.createOrganizationWithOwner(values.orgName, slug)

      setStep('done')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Setup failed. Please try again.')
    }
  }

  if (step === 'done') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="w-full max-w-sm text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-success/10">
            <CheckCircle2 className="h-6 w-6 text-success" />
          </div>
          <h1 className="text-lg font-semibold text-foreground">Workspace created</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Your Jasmean OS workspace is ready. You can now sign in with your credentials.
          </p>
          <Button className="mt-6 w-full" onClick={() => navigate('/login', { replace: true })}>
            Go to sign in
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-8">
      <div className="w-full max-w-md">
        <div className="mb-8 flex flex-col items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-lg font-bold text-primary-foreground">
            J
          </div>
          <div className="text-center">
            <h1 className="text-lg font-semibold tracking-tight text-foreground">Set up Jasmean OS</h1>
            <p className="text-sm text-muted-foreground">Create your workspace and owner account</p>
          </div>
        </div>

        <Card className="border-border/60">
          <CardHeader>
            <CardTitle className="text-base">First-run setup</CardTitle>
            <CardDescription>
              This creates the first organization and assigns you as the owner. This screen is only available once.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="fullName">Full name</Label>
                <Input id="fullName" placeholder="Jane Doe" {...register('fullName')} />
                {errors.fullName && <p className="text-xs text-destructive">{errors.fullName.message}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" placeholder="name@jasmean.com" {...register('email')} />
                {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <Input id="password" type="password" placeholder="••••••••" {...register('password')} />
                {errors.password && <p className="text-xs text-destructive">{errors.password.message}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="orgName">Organization name</Label>
                <Input id="orgName" {...register('orgName')} />
                {errors.orgName && <p className="text-xs text-destructive">{errors.orgName.message}</p>}
              </div>

              {error && (
                <div className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {error}
                </div>
              )}

              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Create workspace
              </Button>
            </form>
          </CardContent>
        </Card>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-primary hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  )
}
