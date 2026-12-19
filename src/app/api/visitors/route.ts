import { Redis } from "@upstash/redis";

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.UPSTASH_REDIS_REST_TOKEN,
});

export async function POST(request: Request) {
  try {
    // Increment the visitor counter by 1
    const count = await redis.incr("visitor_count");
    
    return Response.json({ count }, { status: 200 });
  } catch (error) {
    console.error("Error tracking visitor:", error);
    // Fallback: return a default count if Redis fails
    return Response.json({ count: 0 }, { status: 200 });
  }
}

export async function GET() {
  try {
    // Get current visitor count
    const count = (await redis.get<number>("visitor_count")) || 0;
    
    return Response.json({ count }, { status: 200 });
  } catch (error) {
    console.error("Error fetching visitor count:", error);
    return Response.json({ count: 0 }, { status: 200 });
  }
}
