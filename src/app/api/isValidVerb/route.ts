import { NextResponse } from "next/server";
import { processVerb } from "gules";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const verb = searchParams.get("verb");

    if (!verb) {
      return NextResponse.json(
        {
          error:
            'Entrada inválida: "verb" é obrigatório e deve ser uma string.',
        },
        { status: 400 },
      );
    }

    const result = await processVerb(verb);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return NextResponse.json(
      { error: "Erro interno no servidor." },
      { status: 500 },
    );
  }
}
