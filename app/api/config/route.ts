import { NextResponse } from 'next/server';
import { getPublicServerConfig } from '@/lib/config';

export async function GET() {
  return NextResponse.json(getPublicServerConfig());
}
