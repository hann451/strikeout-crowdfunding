import logging
import json
import azure.functions as func

from common.storage import (
    get_table_service_client,
    ensure_tables,
    get_campaign_info,
    get_recent_supports
)

GOAL_AMOUNT = 500000

def main(req: func.HttpRequest) -> func.HttpResponse:
    logging.info('GET /api/status - Status request received.')

    # 数字の盛り方を変えたい場合は、基本的にはフロントエンド側で調整してください
    try:
        client = get_table_service_client()
        ensure_tables(client)
        
        info = get_campaign_info(client)
        recent = get_recent_supports(client, limit=10)

        response_data = {
            "goal_amount": GOAL_AMOUNT,
            "raised_amount": info["raised_amount"],
            "supporter_count": info["supporter_count"],
            "recent_supports": recent
        }

        return func.HttpResponse(
             json.dumps(response_data),
             mimetype="application/json",
             status_code=200
        )
    except Exception as e:
        logging.error(f"Status API Error: {e}")
        return func.HttpResponse(
             json.dumps({"error": str(e)}),
             mimetype="application/json",
             status_code=500
        )
