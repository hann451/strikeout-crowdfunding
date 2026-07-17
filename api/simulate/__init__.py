import logging
import json
import random
import azure.functions as func

from common.storage import (
    get_table_service_client,
    ensure_tables,
    update_campaign_info,
    add_support_logs_batch
)

def main(req: func.HttpRequest) -> func.HttpResponse:
    logging.info('POST /api/simulate - Simulation request received.')

    try:
        try:
            req_body = req.get_json()
        except ValueError:
            return func.HttpResponse("Invalid JSON", status_code=400)

        count = int(req_body.get('count', 10))
        min_amount = int(req_body.get('min_amount', 1000))
        max_amount = int(req_body.get('max_amount', 5000))
        
        if count <= 0 or count > 500:
            return func.HttpResponse("Count must be between 1 and 500", status_code=400)

        client = get_table_service_client()
        ensure_tables(client)
        
        total_added = 0
        logs_data = []
        for i in range(count):
            amt = random.randint(min_amount, max_amount)
            total_added += amt
            logs_data.append({"name": f"シミュレータ{i+1}号", "amount": amt})
            
        # キャンペーン情報の更新
        new_amount, new_count = update_campaign_info(client, total_added, count)
        
        # ログの追加
        add_support_logs_batch(client, logs_data)

        response_data = {
            "message": f"Successfully simulated {count} supports.",
            "total_added": total_added,
            "current_raised_amount": new_amount,
            "current_supporter_count": new_count
        }

        return func.HttpResponse(
             json.dumps(response_data),
             mimetype="application/json",
             status_code=200
        )
    except Exception as e:
        logging.error(f"Simulate API Error: {e}")
        return func.HttpResponse(
             json.dumps({"error": str(e)}),
             mimetype="application/json",
             status_code=500
        )
