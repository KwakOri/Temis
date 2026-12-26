import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from './middleware';
import { supabaseAdminServer } from '../supabase-admin-server';
import { isAdminEmail } from './session';

/**
 * 관리자 권한 확인
 * @param userId - 사용자 ID
 * @returns 관리자 여부
 */
export async function isAdmin(userId: string | number): Promise<boolean> {
  try {
    const numericId = Number(userId);
    if (isNaN(numericId) || numericId <= 0) {
      return false;
    }

    const { data: user, error } = await supabaseAdminServer
      .from('users')
      .select('email, role')
      .eq('id', numericId)
      .single();
    
    if (error || !user) {
      return false;
    }

    // role 기반 관리자 확인 또는 이메일 기반 확인
    if (user.role === 'admin') {
      return true;
    }
    
    // 관리자 이메일 목록 (ADMIN_EMAILS 환경 변수, 없으면 해당 없음)
    return isAdminEmail(user.email);
  } catch (error) {
    console.error('Admin check error:', error);
    return false;
  }
}

/**
 * 관리자 권한이 필요한 API Route에서 사용할 미들웨어 (레거시)
 */
export async function requireAdminLegacy(request: NextRequest) {
  try {
    // 먼저 인증 확인
    const authResult = await requireAuth(request);
    
    if (authResult instanceof NextResponse) {
      return authResult; // 인증 실패
    }

    const { user } = authResult;

    // 관리자 권한 확인 (requireAuth가 DB 현재 role을 채우지만, 한 번 더 DB로 확인)
    const adminCheck = user.role === 'admin' && (await isAdmin(user.userId));
    
    if (!adminCheck) {
      return NextResponse.json(
        { error: '관리자 권한이 필요합니다.' },
        { status: 403 }
      );
    }

    return { user };
  } catch (error) {
    console.error('Admin middleware error:', error);
    return NextResponse.json(
      { error: '권한 확인 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}

