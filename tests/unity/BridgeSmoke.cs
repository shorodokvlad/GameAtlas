using UnityEngine;
using UnityEditor;
using System.IO;
using System.Reflection;
using System;
using GameAtlas.Editor;

// Run only in a disposable project with the opt-in sentinel.
[Unity.Scripting.LifecycleManagement.NoAutoStaticsCleanup]
public static class BridgeSmoke
{
    static readonly Type T = typeof(Bridge);
    const BindingFlags Flags = BindingFlags.Static | BindingFlags.NonPublic;
    static void Check(bool success, string reason) { if (!success) throw new Exception(reason); }
    static string Read(string path) => File.ReadAllText(path);
    static void Tick()
    {
        foreach (var field in new[]{"poll","nextScan","heartbeat"}) T.GetField(field,Flags).SetValue(null,0d);
        T.GetMethod("Tick",Flags).Invoke(null,null);
    }
    public static void Run()
    {
        Check(File.Exists(".atlas-smoke"), "Temporary test project required");
        var root = new GameObject("AtlasRoot");
        var child = new GameObject("AtlasChild");
        child.transform.parent = root.transform;
        child.SetActive(false);
        var fixture = ScriptableObject.CreateInstance<AtlasFixture>();
        var path = AssetDatabase.GenerateUniqueAssetPath("Assets/AtlasFixture.asset");
        AssetDatabase.CreateAsset(fixture,path);
        Bridge.Toggle();
        try
        {
            Tick();
            var dir = (string)T.GetField("directory",Flags).GetValue(null);
            var file = Path.Combine(dir,"snapshot.json");
            var snapshot = Read(file);
            Check(snapshot.Contains("AtlasChild") && snapshot.Contains("Transform"),"Missing hierarchy");
            var session = T.GetField("Session",Flags).GetValue(null);
            var rev = T.GetField("revision",Flags).GetValue(null);
            var objects=(System.Collections.Generic.List<GameObject>)T.GetField("Objects",Flags).GetValue(null);
            var id=objects.IndexOf(child);
            var request = Path.Combine(dir,"request.json");
            File.WriteAllText(request,"{\"session\":\""+session+"\",\"id\":\"first\",\"node\":"+id+",\"revision\":"+rev+"}");
            Tick();
            Check(Selection.activeObject==child,"GameObject selection failed");
            File.WriteAllText(request,"{\"session\":\""+session+"\",\"id\":\"second\",\"node\":-1,\"path\":\""+path+"\"}");
            Tick();
            Check(Selection.activeObject==fixture,"Asset selection failed");
            Check(Read(file).Contains("damage") && Read(file).Contains("\"value\":\"17\""),"Missing serialized fields");
            Check(Read(file).Contains("\"issues\":0"),"Optional null reference marked broken");
            File.WriteAllText(path,Read(path).Replace("optional: {fileID: 0}","optional: {fileID: 123456, guid: 12345678901234567890123456789012, type: 3}"));
            AssetDatabase.ImportAsset(path,ImportAssetOptions.ForceUpdate);
            Selection.activeObject = AssetDatabase.LoadMainAssetAtPath(path);
            T.GetMethod("Mark",Flags).Invoke(null,null);
            Tick();
            Check(Read(file).Contains("Broken reference"),"Broken reference not found");
            var marker = root.AddComponent<AtlasMarker>();
            var guid = AssetDatabase.AssetPathToGUID(AssetDatabase.GetAssetPath(MonoScript.FromMonoBehaviour(marker)));
            var prefab = AssetDatabase.GenerateUniqueAssetPath("Assets/Broken.prefab");
            PrefabUtility.SaveAsPrefabAsset(root,prefab);
            File.WriteAllText(prefab,Read(prefab).Replace(guid,"12345678901234567890123456789012"));
            AssetDatabase.ImportAsset(prefab,ImportAssetOptions.ForceUpdate);
            PrefabUtility.InstantiatePrefab(AssetDatabase.LoadMainAssetAtPath(prefab));
            T.GetMethod("Mark",Flags).Invoke(null,null);
            Tick();
            Check(Read(file).Contains("Missing script"),"Missing script not found");
            Debug.Log("ATLAS_TEST passed hierarchy, selection, ScriptableObject, broken reference and missing script checks");
        }
        finally { Bridge.Toggle(); }
    }
}
