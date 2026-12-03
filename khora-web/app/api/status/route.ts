import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
	try {
		return NextResponse.json({
			geminiConfigured: !!process.env.GEMINI_API_KEY,
		});
	} catch (e) {
		return NextResponse.json({ geminiConfigured: false });
	}
}
