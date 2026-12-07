import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { auth } from '@/api/auth';
import { clearCookingSession } from '@/hooks/useCookingSession';
import { clearRunningLow } from '@/hooks/useRunningLow';
import { clearRestTimer } from '@/hooks/useRestTimer';
import { clearShoppingList } from '@/hooks/useShoppingList';
import type { Credentials, VerifyEmailInput } from '@/types/auth';

// auth hooks: one for reading the session, one per write
const SESSION_KEY = ['session'];

export function useSession() {
    const queryClient = useQueryClient();

    // Supabase can change the session on its own (token refresh, expiry, sign out elsewhere),
    // so push every change into the cache; the root layout's guards re-run from it
    useEffect(() => {
        return auth.onChange((session) => queryClient.setQueryData(SESSION_KEY, session));
    }, [queryClient]);

    return useQuery({
        queryKey: SESSION_KEY,
        queryFn: () => auth.getSession(),
        // the listener above keeps the session current, so never refetch it on a timer or focus
        staleTime: Infinity,
    });
}

export function useSignUp() {
    return useMutation({
        mutationFn: (credentials: Credentials) => auth.signUp(credentials),
    });
}

export function useSignIn() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (credentials: Credentials) => auth.signIn(credentials),
        onSuccess: (session) => queryClient.setQueryData(SESSION_KEY, session)
    });
}

export function useSignOut() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async () => {
            await auth.signOut();
            await clearCookingSession();
            await clearShoppingList();
            await clearRunningLow();
            await clearRestTimer();
        },
        // drop everything cached for this user so the next sign in starts clean
        onSuccess: () => {
            queryClient.clear();
            queryClient.setQueryData(SESSION_KEY, null);
        },
    });
}

export function useVerifyEmail() {
    const queryClient = useQueryClient();
    return useMutation({
        // verifying is how a new account starts, so it starts without leftover device state
        mutationFn: async (input: VerifyEmailInput) => {
            const session = await auth.verifyEmail(input);
            await clearCookingSession();
            await clearShoppingList();
            await clearRunningLow();
            await clearRestTimer();
            queryClient.removeQueries({ queryKey: ['cooking-session'] });
            queryClient.removeQueries({ queryKey: ['shopping-list'] });
            return session;
        },
        // a verified email means a signed in user, so the cache gets the new session
        onSuccess: (session) => queryClient.setQueryData(SESSION_KEY, session),
    });
}

export function useResendCode() {
    return useMutation({
        mutationFn: (email: string) => auth.resendCode(email),
    });
}