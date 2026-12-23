"""Les messages MCP écrits à la main dans la leçon llm-22 ont la forme du protocole du SDK mcp épinglé.

La leçon simule le transport (des dictionnaires Python au lieu de JSON sur stdio ou HTTP), pas les messages : ce test
les valide contre les modèles pydantic du SDK officiel, avec leurs noms de champs du protocole (camelCase).
"""
import mcp.types as t

VERSION = "2026-07-28"


def test_version_du_protocole():
    assert t.LATEST_PROTOCOL_VERSION == VERSION


def test_initialize():
    t.InitializeRequestParams.model_validate({"protocolVersion": VERSION, "capabilities": {},
                                              "clientInfo": {"name": "boucle", "version": "1.0"}})
    r = t.InitializeResult.model_validate({"protocolVersion": VERSION, "capabilities": {"tools": {}},
                                           "serverInfo": {"name": "credit-boucle", "version": "1.0"}})
    assert r.server_info.name == "credit-boucle"


def test_tools_list_et_call():
    r = t.ListToolsResult.model_validate({"tools": [{"name": "taux_du_jour", "description": "…",
                                                     "inputSchema": {"type": "object", "properties": {}}}]})
    assert r.tools[0].input_schema["type"] == "object"
    p = t.CallToolRequestParams.model_validate({"name": "taux_du_jour", "arguments": {"duree_mois": 60}})
    assert p.arguments == {"duree_mois": 60}
    c = t.CallToolResult.model_validate({"content": [{"type": "text", "text": "4,9 %"}], "isError": False})
    assert c.content[0].text == "4,9 %" and c.is_error is False


def test_erreur_methode_inconnue():
    assert t.METHOD_NOT_FOUND == -32601
    t.JSONRPCError.model_validate({"jsonrpc": "2.0", "id": 3, "error": {"code": -32601, "message": "Method not found"}})
