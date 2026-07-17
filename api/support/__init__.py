import logging
import json
import azure.functions as func

from common.storage import (
    get_table_service_client,
    ensure_tables,
    update_campaign_info,
    add_support_log
)

GOAL_AMOUNT = 500000

def main(req: func.HttpRequest) -> func.HttpResponse:
    logging.info('POST /api/support - Support request received.')

    # 数字の盛り方を変えたい場合は、基本的にはフロントエンド側で調整してください
    try:
        try:
            req_body = req.get_json()
        except ValueError:
            return func.HttpResponse("Invalid JSON", status_code=400)

        amount = int(req_body.get('plan_amount', 0))
        name = req_body.get('name', '匿名希望')
        
        if amount <= 0:
            return func.HttpResponse("Invalid amount", status_code=400)

        client = get_table_service_client()
        ensure_tables(client)
        
        # キャンペーン情報の更新
        new_amount, new_count = update_campaign_info(client, amount, 1)
        
        # ログの追加
        add_support_log(client, name, amount)

        response_data = {
            "goal_amount": GOAL_AMOUNT,
            "raised_amount": new_amount,
            "supporter_count": new_count,
            "recent_supports": [], # クライアントは再度statusを取るので空でOK
            "success": True
        }

        return func.HttpResponse(
             json.dumps(response_data),
             mimetype="application/json",
             status_code=200
        )
    except ValueError:
        return func.HttpResponse("Invalid input", status_code=400)
    except Exception as e:
        logging.error(f"Support API Error: {e}")
        return func.HttpResponse(
             json.dumps({"error": str(e)}),
             mimetype="application/json",
             status_code=500
        )
